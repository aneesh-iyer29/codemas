/**
 * Biome for the station sector (5 o'clock): "Rail Valley" — a working railway landscape with an old mining
 * foothill. The rail network is defined here once (pure maths, no imports beyond util/config) so the terrain
 * (embankments, the cutting, the level yard) and the props (track, poles, the viaduct) agree exactly.
 *
 * Sector frame: u = metres outward along the sector's centre line, v = metres clockwise across it.
 */
import type * as THREE from 'three'
import { type Biome, edgeHill, fbm, noise, smoothstep, snow } from './util'

// ---------------------------------------------------------------------------------------------------------
// Frame

const ANG = (5 / 12) * Math.PI * 2
/** outward unit vector of the sector */
export const OX = Math.sin(ANG), OZ = -Math.cos(ANG)
/** clockwise unit vector across the sector */
export const PX = Math.cos(ANG), PZ = Math.sin(ANG)
export const uOf = (x: number, z: number) => x * OX + z * OZ
export const vOf = (x: number, z: number) => x * PX + z * PZ
export const wX = (u: number, v: number) => u * OX + v * PX
export const wZ = (u: number, v: number) => u * OZ + v * PZ

const DEG = Math.PI / 180

// ---------------------------------------------------------------------------------------------------------
// The rail network

export type TrackPt = {
  x: number
  z: number
  u: number
  v: number
  /** unit heading in world xz */
  dx: number
  dz: number
  /** distance along the track (m) */
  s: number
  /** rail-bed height from the profile (the ground is shaped to it; on bridges it is the deck) */
  y: number
  /** true on the viaduct span (the terrain is left alone underneath) */
  bridge: boolean
  /** true past the tunnel portal (inside the hill, not drawn) */
  tunnel: boolean
  /** true where the track was taken up for the ring railway and Codemas Central (train.md §4.6): not drawn, but
   * kept so every distance along the track, the rail-bed field and the ground it shaped stay as they were */
  cut: boolean
}
export type Track = { id: string; pts: TrackPt[]; gauge: number; corridor: boolean; ballast: boolean }

type Op = { s: number } | { r: number; deg: number }

/** Exact straights and arcs from a start point/heading in (u, v); heading angle phi: 0 = outward, + = toward +v. */
function turtle(u0: number, v0: number, phi0: number, ops: Op[], step = 1) {
  const out: { u: number; v: number; phi: number }[] = [{ u: u0, v: v0, phi: phi0 }]
  let u = u0, v = v0, phi = phi0
  for (const op of ops) {
    if ('s' in op) {
      const n = Math.max(1, Math.round(op.s / step)), ds = op.s / n
      for (let i = 0; i < n; i++) {
        u += Math.cos(phi) * ds
        v += Math.sin(phi) * ds
        out.push({ u, v, phi })
      }
    } else {
      const len = Math.abs(op.deg) * DEG * op.r
      const n = Math.max(1, Math.round(len / step)), dphi = (Math.sign(op.deg) * (len / n)) / op.r
      const chord = 2 * op.r * Math.sin(Math.abs(dphi) / 2)
      for (let i = 0; i < n; i++) {
        const pm = phi + dphi / 2
        u += Math.cos(pm) * chord
        v += Math.sin(pm) * chord
        phi += dphi
        out.push({ u, v, phi })
      }
    }
  }
  return out
}

/** A parametric track from a (u, v) function of t, sampled every ~1 m. */
function param(t0: number, t1: number, f: (t: number) => [number, number], step = 1) {
  const n = Math.max(2, Math.round(Math.abs(t1 - t0) / step))
  const out: { u: number; v: number; phi: number }[] = []
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n
    const [u, v] = f(t)
    const [ua, va] = f(t - 0.05), [ub, vb] = f(t + 0.05)
    out.push({ u, v, phi: Math.atan2(vb - va, ub - ua) })
  }
  return out
}

function finish(id: string, raw: { u: number; v: number; phi: number }[], prof: (u: number, v: number, s: number) => number, o: { gauge?: number; corridor?: boolean; ballast?: boolean; bridge?: (u: number, s: number) => boolean; tunnel?: (u: number, s: number) => boolean; cut?: (u: number, s: number, i: number) => boolean } = {}): Track {
  let s = 0
  const pts: TrackPt[] = raw.map((p, i) => {
    if (i > 0) s += Math.hypot(p.u - raw[i - 1].u, p.v - raw[i - 1].v)
    const hu = Math.cos(p.phi), hv = Math.sin(p.phi)
    return {
      x: wX(p.u, p.v),
      z: wZ(p.u, p.v),
      u: p.u,
      v: p.v,
      dx: hu * OX + hv * PX,
      dz: hu * OZ + hv * PZ,
      s,
      y: prof(p.u, p.v, s),
      bridge: o.bridge?.(p.u, s) ?? false,
      tunnel: o.tunnel?.(p.u, s) ?? false,
      cut: o.cut?.(p.u, s, i) ?? false,
    }
  })
  return { id, pts, gauge: o.gauge ?? 1.435, corridor: o.corridor ?? true, ballast: o.ballast ?? true }
}

/** Main-line rail-bed height as a function of u (it only climbs once it has left the station). */
export function mainY(u: number) {
  return 4 * smoothstep(345, 416, u) + 2 * smoothstep(460, 580, u)
}

/** Where the main line leaves the yard (its buffer stop) and the key places along it. */
export const YARD_V = -31.6
export const STATION = {
  /** start of the station straight (u, v), end of the inner curve */
  u0: 233.3 + 80 * Math.sin(40 * DEG),
  v0: YARD_V + 80 * (1 - Math.cos(40 * DEG)),
  phi: 40 * DEG,
  len: 90,
}
export const VIADUCT = { u0: 418, u1: 459, deck: 4 }
export const PORTAL_U = 576
export const JUNCTION_U = 480
export const BRANCH_U = 522
export const MINE = { u: 528, v: -86, terraceU: 518, terraceV: -76, terraceY: 8.5 }
export const TURNTABLE = { u: STATION.u0 - 42 * Math.cos(STATION.phi), v: STATION.v0 - 42 * Math.sin(STATION.phi), r: 6 }
export const STALLS = [200, 223, 246, 269].map((d) => d * DEG)

const SH = { hu: Math.cos(STATION.phi), hv: Math.sin(STATION.phi) }
/** distance along the station straight from its start to the foot of the old POI's centre (r 330 on the spoke):
 * the station POI's S frame has x = 0 there (station/poi.ts) */
const T_POI = (330 - STATION.u0) * SH.hu + (0 - STATION.v0) * SH.hv

/**
 * The ring railway's cut (train.md §4.6): the yard road ends at a buffer stop at u 226, short of Central's portico,
 * and the heritage platform's tracks begin beyond Central's footprint (u 306); between them MAIN (the r 80 curve and
 * the station straight's inner end), the loop's inner end and the whole turntable spur are taken up. HERITAGE_X is
 * where each is laid from in the POI's S frame (x along track 1; the straight's points stand 1 m apart, at S x ≈ k −
 * 0.97): MAIN from S x −12.97 (u 307.7), the loop from S x −7.97, where it has opened out to 4.4 m from track 1.
 * MAIN's buffer stop stands at S x −12.7 (MAIN_CUT.stop), against the buffers of the standing Express's last coach
 * (S x −12.1), its stays ending at u 306, where Central's stair tower begins (central-notes 13).
 */
export const YARD_END_U = 226
export const HERITAGE_X = { main: -13.2, loop: -8 }
/** where MAIN's heritage buffer stop stands, in S x */
const HERITAGE_STOP_X = -12.7
/** MAIN's distance along where it is taken up (s0 … s1) and at the centre of its heritage buffer stop */
export const MAIN_CUT = {
  s0: YARD_END_U - 172,
  s1: 61.3 + 80 * 40 * DEG + T_POI + HERITAGE_X.main,
  stop: 61.3 + 80 * 40 * DEG + T_POI + HERITAGE_STOP_X,
}

const mainRaw = turtle(172, YARD_V, 0, [{ s: 61.3 }, { r: 80, deg: 40 }, { s: STATION.len }, { r: 110, deg: -40 }, { s: 190.7 }])
const MAIN = finish('main', mainRaw, (u) => mainY(u), {
  bridge: (u, s) => s > 250 && u > VIADUCT.u0 && u < VIADUCT.u1,
  tunnel: (u, s) => s > 250 && u > PORTAL_U,
  cut: (_u, s) => s > MAIN_CUT.s0 + 0.3 && s < MAIN_CUT.s1 - 0.3,
})

/** +Z of the station frame (toward the arriving side, track 2) in (u, v) */
export const STATION_N = { nu: -SH.hv, nv: SH.hu }
/** a point on track 1 of the station straight, t metres from its start, offset `o` m toward track 2 */
export const stationUV = (t: number, o = 0): [number, number] => [STATION.u0 + SH.hu * t + STATION_N.nu * o, STATION.v0 + SH.hv * t + STATION_N.nv * o]

const loopOff = (t: number) => 4.6 * smoothstep(25, 37, t) * (1 - smoothstep(76, 88, t))
// (sampled every metre of t from 25: point i stands at t = 25 + i)
const LOOP = finish('loop', param(25, 88, (t) => stationUV(t, loopOff(t))), () => 0, { cut: (_u, _s, i) => 25 + i < T_POI + HERITAGE_X.loop - 0.3 })

const sidingA = finish('sidingA', param(226, 176, (u) => [u, YARD_V + 7.8 * smoothstep(226, 211, u)]), () => 0)
// (siding B's turnout end crossed the corner of Codemas Central's forecourt, at u 200 and v -22: it is taken up from
// u 197, where layout.ts stands a buffer stop, so its ballast and the stop's stays end clear of the paving)
const sidingB = finish('sidingB', param(206, 180, (u) => [u, YARD_V + 7.8 + 7.8 * smoothstep(206, 191, u)]), () => 0, { cut: (u) => u > 197.5 })
const spur = finish('spur', param(0, 42 - TURNTABLE.r - 0.3, (t) => [STATION.u0 - SH.hu * t, STATION.v0 - SH.hv * t]), () => 0, { cut: () => true })
const stalls = STALLS.map((a, i) => finish(`stall${i}`, param(TURNTABLE.r + 0.4, 19.5, (t) => [TURNTABLE.u + Math.cos(a) * t, TURNTABLE.v + Math.sin(a) * t]), () => 0))

const branchY0 = mainY(JUNCTION_U)
const branchRaw = turtle(JUNCTION_U, 70.7, 0, [{ r: BRANCH_U - JUNCTION_U, deg: -90 }, { s: 70.7 - (BRANCH_U - JUNCTION_U) + 58 }])
const branchLen = (Math.PI / 2) * (BRANCH_U - JUNCTION_U) + 70.7 - (BRANCH_U - JUNCTION_U) + 58
const BRANCH = finish('branch', branchRaw, (_u, _v, s) => branchY0 + (MINE.terraceY - branchY0) * smoothstep(8, branchLen - 6, s))

/** Every standard-gauge track, in drawing order. */
export const TRACKS: Track[] = [MAIN, LOOP, sidingA, sidingB, spur, ...stalls, BRANCH]
export const MAIN_TRACK = MAIN
export const BRANCH_TRACK = BRANCH

// ---------------------------------------------------------------------------------------------------------
// A distance field to the rail beds (for embankments, cuttings, sooty snow and keeping trees off the line)

const G = { u0: 150, v0: -120, cell: 2.5, nu: 200, nv: 96 }
const FAR = 99
const gridD = new Float32Array(G.nu * G.nv).fill(FAR)
const gridY = new Float32Array(G.nu * G.nv)
;(() => {
  // (far enough out for the sooty wash that fades away from the line over ~45 m)
  const R = 48
  for (const tr of TRACKS) {
    if (!tr.corridor) continue
    const P = tr.pts
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1]
      if (a.bridge || b.bridge || a.tunnel || b.tunnel) continue
      // the cutting ends square at the portal face (no rounded cap carving into the hill above the tunnel)
      const squareEnd = tr === MAIN && a.u > 540
      const su = b.u - a.u, sv = b.v - a.v, l2 = su * su + sv * sv || 1
      const i0 = Math.max(0, Math.floor((Math.min(a.u, b.u) - R - G.u0) / G.cell)), i1 = Math.min(G.nu - 1, Math.ceil((Math.max(a.u, b.u) + R - G.u0) / G.cell))
      const j0 = Math.max(0, Math.floor((Math.min(a.v, b.v) - R - G.v0) / G.cell)), j1 = Math.min(G.nv - 1, Math.ceil((Math.max(a.v, b.v) + R - G.v0) / G.cell))
      for (let gi = i0; gi <= i1; gi++) {
        const u = G.u0 + gi * G.cell
        for (let gj = j0; gj <= j1; gj++) {
          const v = G.v0 + gj * G.cell
          if (squareEnd && u > PORTAL_U) continue
          let t = ((u - a.u) * su + (v - a.v) * sv) / l2
          t = t < 0 ? 0 : t > 1 ? 1 : t
          const d = Math.hypot(u - a.u - su * t, v - a.v - sv * t)
          const k = gi * G.nv + gj
          if (d < gridD[k]) {
            gridD[k] = d
            gridY[k] = a.y + (b.y - a.y) * t
          }
        }
      }
    }
  }
})()

let _d = FAR, _y = 0
/** Distance (m) to the nearest rail bed and that bed's height, into _d/_y. */
function railAt(u: number, v: number) {
  const fu = (u - G.u0) / G.cell, fv = (v - G.v0) / G.cell
  const i = Math.floor(fu), j = Math.floor(fv)
  if (i < 0 || j < 0 || i >= G.nu - 1 || j >= G.nv - 1) {
    _d = FAR
    return
  }
  const k = i * G.nv + j
  const d00 = gridD[k], d01 = gridD[k + 1], d10 = gridD[k + G.nv], d11 = gridD[k + G.nv + 1]
  if (d00 >= FAR && d01 >= FAR && d10 >= FAR && d11 >= FAR) {
    _d = FAR
    return
  }
  const a = fu - i, b = fv - j
  const m = Math.min(d00, d01, d10, d11) + 3 * G.cell
  const c00 = Math.min(d00, m), c01 = Math.min(d01, m), c10 = Math.min(d10, m), c11 = Math.min(d11, m)
  _d = (c00 * (1 - b) + c01 * b) * (1 - a) + (c10 * (1 - b) + c11 * b) * a
  _y = (gridY[k] * (1 - b) + gridY[k + 1] * b) * (1 - a) + (gridY[k + G.nv] * (1 - b) + gridY[k + G.nv + 1] * b) * a
}

/** Distance from a world point to the nearest rail bed (99 if far away). */
export function railDistance(x: number, z: number) {
  railAt(uOf(x, z), vOf(x, z))
  return _d
}

// ---------------------------------------------------------------------------------------------------------
// Terrain features

/** u of the gully's centre line at lateral position v */
export const gullyU = (v: number) => 434 + 6 * Math.sin(v / 37 + 0.4)
/** half-width of the gully's flat floor */
export const GULLY_FLOOR = 3.5
/** side width of the gully (its tapering ends are the gentle ways down) */
const GULLY_SIDE = 12
/** 0..1 how deep the gully is here (it fades out before the sector borders) */
const gullyTaper = (off: number) => 1 - smoothstep(0.185, 0.24, Math.abs(off))
export const GULLY_DEPTH = 8

export const SLAG = [
  { u: 490, v: -100, h: 8, r: 16 },
  { u: 552, v: -112, h: 10, r: 17 },
  { u: 468, v: -76, h: 4.5, r: 12 },
]
const PORTAL_HILL = { u: 602, v: 72, h: 27, r: 52 }
/** the sledging hill in the village fields: a smooth round knoll */
export const SLEDGE_HILL = { u: 304, v: 57, h: 3.3, r: 15 }
/** the tunnel portal's face stands this far out from where the cutting ends, so the mouth is clear of the hill */
export const PORTAL_FACE_U = PORTAL_U - 5.5
/** backdrop: a pass through the hills that the high trestle spans */
export const PASS = { v: -18, w: 34, u0: 620, u1: 840 }
const BACK_SPOIL = [
  { u: 640, v: -96, h: 9, r: 18 },
  { u: 705, v: -128, h: 8, r: 16 },
  { u: 612, v: -58, h: 6, r: 13 },
]

/** The level freight yard (height 0). */
export function yardMask(u: number, v: number) {
  return smoothstep(160, 170, u) * (1 - smoothstep(282, 294, u)) * smoothstep(-70, -62, v) * (1 - smoothstep(-10, -4, v))
}

const cone = (du: number, dv: number, h: number, r: number) => {
  const d2 = du * du + dv * dv
  if (d2 >= r * r) return 0
  const t = Math.sqrt(d2) / r
  // rounded cone: a soft top and a flared foot
  return h * (1 - t) * (1 - t * 0.35) * smoothstep(0, 0.25, 1 - t) + h * 0.02 * (1 - t)
}

/** the shared snow drifts (shape.ts adds them on top of every biome); cancelled on rail beds so they're level */
const drift = (x: number, z: number) => 0.38 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.068) + 0.22 * Math.sin(x * 0.19 + z * 0.16) + 0.1 * Math.sin(z * 0.43 - x * 0.31)

let _gs = 0 // gully side steepness (0..1) of the last natural() call, for colour
let _gd = 0 // gully depth factor
/** Terrain before the rail beds are cut in. */
function natural(x: number, z: number, u: number, v: number, off: number) {
  let h = 0.7 * fbm(x * 0.017, z * 0.017, 2)
  // a broad rise toward the gully rim, then the outer land climbing toward the hills
  h += 1.2 * smoothstep(350, 418, u) + 0.6 * smoothstep(440, 470, u) + 4.4 * smoothstep(470, 570, u)
  // old-forest hummocks toward 4 o'clock
  if (off < -0.1) h += 1.3 * Math.max(0, fbm(x * 0.03 + 7, z * 0.03, 2)) * smoothstep(-0.1, -0.2, off)
  // the gully
  _gs = 0
  _gd = 0
  const gu = gullyU(v), dg = u - gu
  const ad = Math.abs(dg)
  if (ad < 40) {
    const side = GULLY_SIDE
    const taper = gullyTaper(off)
    if (taper > 0 && ad < GULLY_FLOOR + side) {
      const t = ad <= GULLY_FLOOR ? 0 : (ad - GULLY_FLOOR) / side
      const prof = 1 - t * t * (3 - 2 * t)
      h -= GULLY_DEPTH * taper * prof + 0.012 * v * taper * prof
      // the frozen stream bed stays above -7.25 (the shared ground ripple adds up to ±0.7 on top)
      if (h < -7.25) h = -7.25
      _gs = 6 * t * (1 - t) * taper
      _gd = prof * taper
    }
  }
  // the mining foothill with a level terrace for the pithead
  const fu = u - MINE.u, fv = v - MINE.v, fd2 = fu * fu + fv * fv
  if (fd2 < 82 * 82) {
    const t = 1 - fd2 / (82 * 82)
    h += 10.5 * t * t
    const td = Math.hypot(u - MINE.terraceU, v - MINE.terraceV)
    if (td < 36) h += (MINE.terraceY - h) * (1 - smoothstep(24, 36, td))
  }
  for (const s of SLAG) {
    const du = u - s.u, dv = v - s.v
    if (Math.abs(du) < s.r && Math.abs(dv) < s.r) h += cone(du, dv, s.h, s.r)
  }
  {
    const du = u - SLEDGE_HILL.u, dv = v - SLEDGE_HILL.v
    if (Math.abs(du) < SLEDGE_HILL.r && Math.abs(dv) < SLEDGE_HILL.r) {
      const d = Math.sqrt(du * du + dv * dv)
      if (d < SLEDGE_HILL.r) {
        const t = 1 - d / SLEDGE_HILL.r
        h += SLEDGE_HILL.h * t * t * (3 - 2 * t)
      }
    }
  }
  if (u > 540) {
    const pu = u - PORTAL_HILL.u, pv = v - PORTAL_HILL.v, pd2 = pu * pu + pv * pv
    if (pd2 < PORTAL_HILL.r * PORTAL_HILL.r) {
      const t = 1 - pd2 / (PORTAL_HILL.r * PORTAL_HILL.r)
      h += PORTAL_HILL.h * t * t
    }
  }
  if (u > 590) {
    for (const s of BACK_SPOIL) {
      const du = u - s.u, dv = v - s.v
      if (Math.abs(du) < s.r && Math.abs(dv) < s.r) h += cone(du, dv, s.h, s.r)
    }
    // the pass the high trestle crosses: a notch through the edge hills
    const pv = Math.abs(v - PASS.v - 6 * Math.sin(u * 0.02))
    if (pv < PASS.w && u > PASS.u0 - 30) {
      const k = 1 - smoothstep(PASS.w * 0.25, PASS.w, pv)
      h -= 0.55 * edgeHill(x, z) * k * smoothstep(PASS.u0 - 30, PASS.u0 + 40, u) * (1 - smoothstep(PASS.u1 - 40, PASS.u1 + 10, u))
    }
  }
  return h
}

function height(x: number, z: number, r: number, off: number) {
  const u = uOf(x, z), v = vOf(x, z)
  let h = natural(x, z, u, v, off)
  railAt(u, v)
  // no fill under the viaduct: the gully runs on beneath it (the abutments hide the embankment ends)
  const span = Math.abs(v - 70.6) < 24 ? smoothstep(VIADUCT.u0 - 3, VIADUCT.u0 + 2, u) * (1 - smoothstep(VIADUCT.u1 - 2, VIADUCT.u1 + 3, u)) : 0
  if (_d < 40 && span < 1) {
    const target = _y - drift(x, z) - (r > 548 ? edgeHill(x, z, r) : 0)
    const dh = Math.abs(target - h)
    const shoulder = target > h ? Math.min(11, 3 + 2.3 * dh) : Math.min(16, 3 + 1.25 * dh)
    const w = (1 - smoothstep(3.6, 3.6 + shoulder, _d)) * (1 - span)
    if (w > 0) h += (target - h) * w
  }
  const ym = yardMask(u, v)
  if (ym > 0) h += (-drift(x, z) - h) * ym
  return h
}

// ---------------------------------------------------------------------------------------------------------
// Colour

const C = {
  /** the sooty wash that spreads away from the line */
  soot: [0.74, 0.71, 0.7],
  /** cinders and trodden soot close to the tracks */
  cinder: [0.56, 0.52, 0.5],
  ballast: [0.45, 0.41, 0.37],
  yard: [0.5, 0.47, 0.45],
  coal: [0.14, 0.13, 0.15],
  rock: [0.5, 0.45, 0.43],
  /** the gully's blue-grey ribbon of drifted snow over the frozen stream */
  floor: [0.66, 0.76, 0.88],
  spoil: [0.55, 0.5, 0.46],
  slag: [0.19, 0.18, 0.2],
  /** village fields: warm, cool and stubbly snow, the hedge lines between them */
  field: [0.97, 0.93, 0.83],
  fieldCool: [0.85, 0.89, 0.98],
  stubble: [0.8, 0.74, 0.62],
  hedgeLine: [0.62, 0.66, 0.6],
}
const mix = (out: THREE.Color, c: number[], t: number) => {
  if (t <= 0) return
  if (t > 1) t = 1
  out.r += (c[0] - out.r) * t
  out.g += (c[1] - out.g) * t
  out.b += (c[2] - out.b) * t
}
/** dark coal and cinder patches on the ground (coal stage, coal merchant, the spilled wagon, the tipple, the
 * coal bays and crane on the yard apron, the shed) */
export const COAL_PATCHES: { u: number; v: number; r: number }[] = [
  { u: 205, v: -41, r: 17 },
  { u: 229, v: 37, r: 12 },
  { u: 512, v: -14, r: 10 },
  { u: 521, v: -55, r: 15 },
  { u: 277, v: -34, r: 13 },
  { u: 196, v: -28, r: 9 },
]
/**
 * The village fields toward 6 o'clock are bounded by real features (layout.ts plants them): the long hedgerow
 * and two post-and-rail fence lines; past the second fence the fields change at the lane and toward the
 * station. Each field gets its own shade of snow; the hedgerow shows as a dark line, the fences as headlands.
 */
export const FIELD_HEDGE: [[number, number], [number, number]] = [[140, 30.5], [292, 70.5]]
export const FIELD_FENCES: [[number, number], [number, number]][] = [
  [[150, 9], [152, 35]],
  [[200, 8.2], [205, 44]],
]
const fieldHash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** distance from (u, v) to the segment a-b, and which side of its line the point is on (+1 / -1) */
let _side = 1
const segDist = (u: number, v: number, a: [number, number], b: [number, number]) => {
  const su = b[0] - a[0], sv = b[1] - a[1], l2 = su * su + sv * sv
  let t = ((u - a[0]) * su + (v - a[1]) * sv) / l2
  _side = su * (v - a[1]) - sv * (u - a[0]) > 0 ? 1 : -1
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return Math.hypot(u - a[0] - su * t, v - a[1] - sv * t)
}
/** u of a fence line (extended) at lateral v */
const fenceU = (f: [[number, number], [number, number]], v: number) => f[0][0] + ((v - f[0][1]) * (f[1][0] - f[0][0])) / (f[1][1] - f[0][1])

function color(x: number, z: number, _r: number, off: number, out: THREE.Color) {
  snow(x, z, out)
  const u = uOf(x, z), v = vOf(x, z)
  natural(x, z, u, v, off)
  const n = noise(x * 0.11, z * 0.11)
  // open village fields toward 6 o'clock, each its own shade of snow, bounded by the hedgerow and the fences
  if (off > 0.07 && u < 430) {
    const k = smoothstep(0.07, 0.13, off) * (1 - smoothstep(400, 430, u))
    const dH = segDist(u, v, FIELD_HEDGE[0], FIELD_HEDGE[1])
    const beyond = _side > 0 ? 1 : 0
    const band = (u > fenceU(FIELD_FENCES[0], v) ? 1 : 0) + (u > fenceU(FIELD_FENCES[1], v) ? 1 : 0) + (u > 262 + 0.3 * v ? 1 : 0) + (u > 338 ? 1 : 0)
    const h = fieldHash(band, beyond + 3)
    mix(out, h < 0.4 ? C.field : h < 0.75 ? C.fieldCool : C.stubble, k * (h < 0.75 ? 0.66 : 0.58))
    mix(out, C.hedgeLine, k * (1 - smoothstep(1.2, 3.8, dH)) * 0.6)
    const dF = Math.min(segDist(u, v, FIELD_FENCES[0][0], FIELD_FENCES[0][1]), segDist(u, v, FIELD_FENCES[1][0], FIELD_FENCES[1][1]))
    mix(out, C.stubble, k * (1 - smoothstep(0.8, 2.8, dF)) * 0.4)
  }
  // gully: rocky banks, and a blue-grey ribbon of drifted snow over the frozen stream right across the wedge
  const ag = Math.abs(u - gullyU(v))
  if (ag < 12) mix(out, C.floor, (1 - smoothstep(2.5, 11, ag)) * (0.62 + 0.18 * n) * (1 - smoothstep(0.23, 0.27, Math.abs(off))))
  if (_gd > 0) {
    mix(out, C.floor, _gd * 0.35)
    mix(out, C.rock, Math.min(1, _gs) * (0.55 + 0.3 * n))
  }
  // the mine: spoil on the terrace, dark slag dusted with snow on the heaps and spreading round their feet
  const md = Math.hypot(u - MINE.terraceU, v - MINE.terraceV)
  if (md < 48) mix(out, C.spoil, (1 - smoothstep(18, 48, md)) * (0.6 + 0.25 * n))
  for (const s of SLAG) {
    const d = Math.hypot(u - s.u, v - s.v)
    if (d < s.r * 1.3) mix(out, C.slag, (1 - smoothstep(s.r * 0.55, s.r * 1.3, d)) * (0.72 + 0.26 * noise(x * 0.3, z * 0.3)))
  }
  if (u > 600) {
    for (const s of BACK_SPOIL) {
      const d = Math.hypot(u - s.u, v - s.v)
      if (d < s.r * 1.2) mix(out, C.slag, (1 - smoothstep(s.r * 0.45, s.r * 1.2, d)) * (0.6 + 0.3 * n))
    }
  }
  // the cutting walls by the portal show bare rock
  if (u > 540 && u < PORTAL_U + 4) {
    const dv = Math.abs(v - 70.7)
    mix(out, C.rock, smoothstep(4, 7, dv) * (1 - smoothstep(12, 24, dv)) * smoothstep(540, 560, u) * (0.5 + 0.3 * n))
  }
  // around the rails: a sooty wash spreading ~45 m, in patches; cinders close in; ballast right under them
  railAt(u, v)
  if (_d < 50) {
    const patch = 0.55 + 0.45 * fbm(x * 0.03 + 3.1, z * 0.03 - 1.7, 2)
    mix(out, C.soot, (1 - smoothstep(5, 46, _d)) * patch)
    mix(out, C.cinder, (1 - smoothstep(2, 12, _d)) * (0.55 + 0.3 * n))
    mix(out, C.ballast, (1 - smoothstep(1.5, 5, _d)) * 0.75)
  }
  const ym = yardMask(u, v)
  if (ym > 0) mix(out, C.yard, ym * (0.62 + 0.3 * n))
  for (const p of COAL_PATCHES) {
    const du = u - p.u, dv = v - p.v
    if (du * du + dv * dv > p.r * p.r * 2.6) continue
    const d = Math.sqrt(du * du + dv * dv)
    mix(out, C.cinder, (1 - smoothstep(p.r * 0.8, p.r * 1.6, d)) * 0.7)
    mix(out, C.coal, (1 - smoothstep(p.r * 0.3, p.r, d)) * (0.72 + 0.25 * n))
  }
}

// ---------------------------------------------------------------------------------------------------------
// Forest

/**
 * Places that are open on purpose, with their own low features (layout.ts dresses them): the entrance
 * avenue of lamps and birches with the old wagon on its spur, the sheep field, the lookout meadow above the
 * gully, the sledging slope by the village, and the Christmas-tree plantation by the main line.
 */
export const CLEARINGS: { u: number; v: number; ru: number; rv: number }[] = [
  { u: 136, v: 0, ru: 36, rv: 17 },
  { u: 180, v: 28, ru: 26, rv: 15 },
  { u: 472, v: 26, ru: 18, rv: 16 },
  { u: 304, v: 57, ru: 20, rv: 16 },
  { u: 377, v: 84, ru: 42, rv: 13 },
]
/**
 * Where layout.ts stands its buildings and bigger set pieces, as (u, v, radius m) circles with room for a pine's
 * skirt: the shared pines never grow through a hut or a wagon. Kept by hand (this module is pure data);
 * buildLayout warns in development when a set piece stands outside every circle.
 */
export const KEEP_CLEAR: [number, number, number][] = [
  [107.0, 5.6, 4.6], [124.0, 0.0, 9.6], [143.4, 14.3, 8.8], [150.0, 5.6, 5.4], [160.0, 23.5, 5.5], [193.0, 33.5, 4.1],
  [226.0, 41.0, 7.3], [232.5, 34.5, 6.4], [251.0, 22.6, 4.4], [272.4, 29.9, 10.1], [274.0, 53.0, 5.4], [277.5, 68.5, 5.4],
  [281.8, 39.0, 4.8], [290.6, 47.4, 10.4], [310.8, 60.7, 10.1], [336.5, 77.4, 5.7], [336.7, 70.8, 7.3], [365.3, 61.6, 9.3],
  [372.0, -79.0, 5.8], [375.0, -74.1, 5.2], [403.2, 53.2, 7.2], [406.1, 72.1, 4.6], [426.4, 73.1, 4.0], [436.3, 71.6, 5.2],
  [450.4, 73.1, 4.0], [470.4, 67.8, 4.6], [473.0, 27.0, 4.3], [482.5, 101.0, 8.6], [494.7, 71.1, 5.0], [497.0, 44.5, 8.5], [509.5, -67.0, 14.2],
  [509.5, -85.0, 9.0], [511.5, -14.0, 6.8], [512.2, 70.7, 4.2], [515.2, 60.2, 5.2], [519.1, -33.3, 4.6], [523.2, -54.8, 17.4],
  [531.0, -92.0, 4.6], [536.0, 84.5, 5.3], [552.4, 73.6, 5.0],
]
/**
 * The set pieces the ring railway moved out of Codemas Central's footprint (train.md §4.6): the first railway cottage
 * (its centre; it faces -v, its garden toward Central) and the allotments (shifted whole by this much in u and v).
 * KEEP_CLEAR_MOVED keeps the shared pines and boulders off them through the biome's pineVeto, after every draw is made,
 * so the rest of the forest stays exactly as it was; KEEP_CLEAR still lists where they stood (it shapes the density,
 * and a change there would re-roll every pine after it).
 */
export const COTTAGE_1: [number, number] = [238.8, 48.2]
export const ALLOTMENTS_SHIFT: [number, number] = [11, 21.5]
export const KEEP_CLEAR_MOVED: [number, number, number][] = [
  [COTTAGE_1[0], COTTAGE_1[1] - 1.2, 10],
  [244 + ALLOTMENTS_SHIFT[0], 27 + ALLOTMENTS_SHIFT[1], 13.5],
]
const movedClear = (x: number, z: number) => {
  const u = uOf(x, z), v = vOf(x, z)
  return KEEP_CLEAR_MOVED.some(([ku, kv, kr]) => (u - ku) ** 2 + (v - kv) ** 2 < kr * kr)
}

const keepClear = (u: number, v: number) => {
  for (const k of KEEP_CLEAR) {
    const du = u - k[0], dv = v - k[1]
    if (du * du + dv * dv < k[2] * k[2]) return true
  }
  return false
}

/** 0 inside a clearing, rising to 1 at its edge (and beyond) */
export function clearingAt(u: number, v: number) {
  let k = 1
  for (const c of CLEARINGS) {
    const du = (u - c.u) / c.ru, dv = (v - c.v) / c.rv
    const d2 = du * du + dv * dv
    if (d2 < 1.6) k = Math.min(k, smoothstep(0.75, 1.25, Math.sqrt(d2)))
  }
  return k
}

function pines(x: number, z: number, r: number, off: number) {
  const u = uOf(x, z), v = vOf(x, z)
  railAt(u, v)
  if (_d < 14) return 0
  if (yardMask(u, v) > 0.02) return 0
  if (keepClear(u, v)) return 0
  if (Math.abs(u - gullyU(v)) < 19 && Math.abs(off) < 0.24) return 0.04
  if (Math.hypot(u - MINE.u, v - MINE.v) < 72) return 0.05
  if (Math.hypot(u - PORTAL_HILL.u, v - PORTAL_HILL.v) < 40) return 0.1
  if (r > 560) {
    if (Math.abs(v - PASS.v) < 26 && u > 620 && u < 760) return 0.12
    return 0.42
  }
  // the inner valley keeps only a few shared pines (birch copses and scrub of its own instead), the old
  // forest thickens toward 4 o'clock, the village fields open up toward 6
  let p = 0.17
  if (off < -0.13) p += 0.4 * smoothstep(-0.13, -0.24, off)
  if (off > 0.1) p -= 0.12 * smoothstep(0.1, 0.2, off)
  return p * clearingAt(u, v)
}

function rocks(x: number, z: number, _r: number, _off: number) {
  const u = uOf(x, z), v = vOf(x, z)
  railAt(u, v)
  if (_d < 7) return 0
  if (yardMask(u, v) > 0.02) return 0
  return 0.45
}

export const BIOME: Biome = { pines, rocks, pineTint: '#f2f0ec', pineVeto: movedClear, height, color }
