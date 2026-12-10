/**
 * Codemas Central's building (train.md §4.6, §5.4), in the station frame: the forecourt's paving, the steps with a
 * ramp at each end, the Doric portico (12 columns, triglyph frieze, the clock over the central bay, attics with
 * wreaths over the end bays only), and the waiting room: walls with arched doorways, the coffered barrel vault, the
 * lunette over the front doors and the thermal window over the concourse doors (both on the spoke axis and sized for
 * the treetop sightline, §4.7), the end lunettes, engaged Corinthian columns, oak benches, the booking office and six
 * hanging lanterns. Original design: general Beaux-Arts vocabulary, no likenesses or logos.
 */
import { B, BOARD, concourseEnds, FLOOR, station, type Frame, type Pt } from './frame'
import { at, bar, box, Mesh3, round, strip } from './kit'
import { cylinder, ramp, stationBox, type Solid } from './solids'

/**
 * The meshes Central draws: lit with snow on top, lit without (inside, under roofs), glowing, glass, and `under`, which
 * has the bare look but casts no shadow (the underside of the snow on the shed's glass).
 */
export type Buckets = { snow: Mesh3; bare: Mesh3; glow: Mesh3; glass: Mesh3; under: Mesh3 }
/** A clock face for the hands: centre, the face's outward yaw (three.js rotation.y of local +Z) and radius. */
export type Clock = { pos: Pt; yaw: number; r: number }
export type Part = { k: Buckets; solids: Solid[]; clocks: Clock[] }

export const COL = {
  stone: '#e8dcc4',
  stoneShade: '#d7c8ab',
  stoneLight: '#f2eadb',
  soffit: '#d3c4a6',
  triglyph: '#c9b896',
  roof: '#6f9b89',
  terrazzoA: '#e9e1d1',
  terrazzoB: '#a09382',
  slabA: '#e2d6be',
  slabB: '#dacdb3',
  coffer: '#d4c6a8',
  cofferRib: '#f1e9d7',
  rosette: '#c7a24e',
  oak: '#8b5a32',
  oakDark: '#5e3b22',
  mahogany: '#5b3426',
  brass: '#c9a24a',
  marble: '#ebe5d8',
  bronze: '#4d4436',
  iron: '#2f3d37',
  leaf: '#7d9150',
  wreath: '#2f5d3a',
  bow: '#b3242e',
  paveA: '#b9b2a8',
  paveB: '#b0a99e',
  paveC: '#c1bab0',
  lamp: '#ffd9a0',
  face: '#fff1d0',
}

const S = (u: number, y: number, v: number): Pt => at(station, u, y, v)

/** A horizontal grid of quads at height y over u0..u1 × v0..v1 (station frame), facing up, coloured per cell. */
function floorGrid(m: Mesh3, u0: number, u1: number, v0: number, v1: number, y: number, cu: number, cv: number, color: (i: number, j: number) => string) {
  const nu = Math.max(1, Math.round((u1 - u0) / cu)), nv = Math.max(1, Math.round((v1 - v0) / cv))
  for (let i = 0; i < nu; i++) {
    const a0 = u0 + ((u1 - u0) * i) / nu, a1 = u0 + ((u1 - u0) * (i + 1)) / nu
    for (let j = 0; j < nv; j++) {
      const b0 = v0 + ((v1 - v0) * j) / nv, b1 = v0 + ((v1 - v0) * (j + 1)) / nv
      m.face([S(a0, y, b0), S(a1, y, b0), S(a1, y, b1), S(a0, y, b1)], color(i, j), S((a0 + a1) / 2, y - 1, (b0 + b1) / 2))
    }
  }
}

/** An opening in a wall: b0..b1 wide, y0..y1 tall; an arched one's y1 is its crown (spring + half its width). */
export type Opening = { b0: number; b1: number; y0: number; y1: number; arch?: boolean }

/**
 * A wall a0..a1 thick, y0..y1 tall and b0..b1 long in frame f, with openings cut out: solid boxes fill each strip
 * between the openings' edges, and each arch's spandrels are filled back in with a comb of quads.
 */
export function wall(m: Mesh3, f: Frame, a0: number, a1: number, y0: number, y1: number, b0: number, b1: number, ops: readonly Opening[], color: string, skip = '') {
  const cuts = new Set<number>([b0, b1])
  for (const o of ops) {
    if (o.b0 > b0 && o.b0 < b1) cuts.add(o.b0)
    if (o.b1 > b0 && o.b1 < b1) cuts.add(o.b1)
  }
  const xs = [...cuts].sort((p, q) => p - q)
  for (let i = 0; i + 1 < xs.length; i++) {
    const p = xs[i], q = xs[i + 1]
    const holes = ops.filter((o) => o.b0 <= p + 1e-6 && o.b1 >= q - 1e-6).sort((h, k) => h.y0 - k.y0)
    let y = y0
    const parts: [number, number][] = []
    for (const h of holes) {
      if (h.y0 > y + 1e-6) parts.push([y, Math.min(h.y0, y1)])
      y = Math.max(y, h.y1)
    }
    if (y < y1 - 1e-6) parts.push([y, y1])
    // only the wall's own two ends may be left open (`skip`); a face between two strips sits inside the solid
    for (const [ya, yb] of parts) {
      let sk = ''
      if (i === 0 && skip.includes('-b')) sk += ' -b'
      if (i + 2 === xs.length && skip.includes('+b')) sk += ' +b'
      box(m, f, a0, a1, ya, yb, p, q, color, { skip: sk })
    }
  }
  // the spandrels of every arched opening, on both faces, and its soffit
  const am = (a0 + a1) / 2
  for (const o of ops) {
    if (!o.arch) continue
    const r = (o.b1 - o.b0) / 2, bc = (o.b0 + o.b1) / 2, spring = o.y1 - r
    const n = Math.max(6, Math.round(r * 5))
    for (let i = 0; i < n; i++) {
      const t0 = Math.PI - (Math.PI * i) / n, t1 = Math.PI - (Math.PI * (i + 1)) / n
      const pb0 = bc + Math.cos(t0) * r, py0 = spring + Math.sin(t0) * r
      const pb1 = bc + Math.cos(t1) * r, py1 = spring + Math.sin(t1) * r
      const mid = (t0 + t1) / 2
      for (const a of [a0, a1]) m.face([at(f, a, py0, pb0), at(f, a, py1, pb1), at(f, a, o.y1, pb1), at(f, a, o.y1, pb0)], color, at(f, am, py0, pb0))
      m.face([at(f, a0, py0, pb0), at(f, a0, py1, pb1), at(f, a1, py1, pb1), at(f, a1, py0, pb0)], color, at(f, am, spring + Math.sin(mid) * r * 1.5, bc + Math.cos(mid) * r * 1.5))
    }
  }
}

// ---- forecourt, steps and floors --------------------------------------------------------------------------------------

function floors({ k, solids }: Part) {
  const { forecourt: F, steps: St, portico: P, hall: H } = B
  // the forecourt: cleared flagstones a touch above the snow
  floorGrid(k.bare, F.u0, F.u1, F.v0, F.v1, 0.06, 2, 2, (i, j) => [COL.paveA, COL.paveB, COL.paveC][(i * 7 + j * 3) % 3])
  // the steps: five risers of 0.19 m, each tread a block from the ground, its ends closed where they stand proud of
  // the ramps beside the flight
  const run = (St.u1 - St.u0) / St.risers, rise = FLOOR / St.risers, sv = St.v - St.ramp
  for (let i = 0; i < St.risers; i++) {
    box(k.bare, station, St.u0 + run * i, St.u0 + run * (i + 1), 0, rise * (i + 1), -sv, sv, COL.slabA, { skip: '-y', faces: { '-a': COL.stoneShade } })
  }
  // a ramp at each end of the flight
  for (const s of [-1, 1]) {
    const v0 = s * sv, v1 = s * St.v
    k.bare.face([S(St.u0, 0, v0), S(St.u1, FLOOR, v0), S(St.u1, FLOOR, v1), S(St.u0, 0, v1)], COL.slabB, S(St.u1, 0, (v0 + v1) / 2))
    k.bare.face([S(St.u0, 0, v1), S(St.u1, 0, v1), S(St.u1, FLOOR, v1)], COL.stoneShade, S(St.u1, 0.3, v0))
  }
  solids.push(ramp(S(St.u0, 0, 0), S(St.u1, FLOOR, 0), St.v * 2, 0.6, 'steps'))
  // the portico's floor (the stylobate) and the hall's: travertine slabs, then a checkerboard terrazzo inside
  box(k.bare, station, P.u0, H.u0 + H.wall, 0, FLOOR, -P.v, P.v, COL.stone, { skip: '-y +y -a' })
  floorGrid(k.bare, P.u0, H.u0 + H.wall, -P.v, P.v, FLOOR, 1.36, 1.36, (i, j) => ((i + j) % 2 ? COL.slabA : COL.slabB))
  box(k.bare, station, H.u0 + H.wall, H.u1, 0, FLOOR, -H.v, H.v, COL.stone, { skip: '-y +y -a +a' })
  floorGrid(k.bare, H.u0 + H.wall, H.u1 - H.wall, -(H.v - H.wall), H.v - H.wall, FLOOR, 1.36, 1.36, (i, j) => ((i + j) % 2 ? COL.terrazzoA : COL.terrazzoB))
  // the thresholds where the concourse doors cross the inner wall
  floorGrid(k.bare, H.u1 - H.wall, H.u1, -(H.v - H.wall), H.v - H.wall, FLOOR, 1, 4, () => COL.slabB)
  solids.push(stationBox(P.u0, H.u0 + H.wall, 0, FLOOR, -P.v, P.v, 'portico-floor'), stationBox(H.u0 + H.wall, H.u1, 0, FLOOR, -H.v, H.v, 'hall-floor'))
}

// ---- the portico ------------------------------------------------------------------------------------------------------

/** One Doric column at station (u, v): plinth, base, a 16-sided fluted shaft, echinus and abacus; about 200 triangles. */
function doric(m: Mesh3, u: number, v: number, scale = 1, capital: string = COL.stone) {
  const p = S(u, 0, v)
  const r = B.portico.colR * scale
  const y0 = FLOOR, top = y0 + (B.portico.top - FLOOR) * scale
  const h = top - y0
  const yaw = -Math.PI / 3
  box(m, station, u - r * 1.2, u + r * 1.2, y0, y0 + 0.25 * scale, v - r * 1.2, v + r * 1.2, COL.stoneShade, { skip: '-y' })
  round(m, p[0], p[2], y0 + 0.25 * scale, y0 + 0.5 * scale, r * 1.18, r * 1.08, 16, COL.stone, { yaw, caps: false })
  round(m, p[0], p[2], y0 + 0.5 * scale, top - h * 0.08, r, r * 0.85, 16, COL.stone, { yaw, flute: 0.86, caps: false })
  round(m, p[0], p[2], top - h * 0.08, top - h * 0.065, r * 0.9, r * 0.9, 16, COL.stoneShade, { yaw, caps: false })
  round(m, p[0], p[2], top - h * 0.065, top - h * 0.03, r * 0.9, r * 1.2, 16, capital, { yaw, caps: false })
  box(m, station, u - r * 1.25, u + r * 1.25, top - h * 0.03, top, v - r * 1.25, v + r * 1.25, COL.stoneLight)
}

function portico({ k, solids, clocks }: Part) {
  const P = B.portico
  const front = 233.4 // the architrave's face, flush with the abaci
  for (let i = 0; i < 12; i++) {
    const v = (i - 5.5) * P.pitch
    doric(k.bare, P.colU, v)
    const c = S(P.colU, 0, v)
    solids.push(cylinder(c[0], c[2], FLOOR, P.top, P.colR, 'column'))
  }
  const back = B.hall.u0 // the entablature stops at the hall's wall face
  // architrave and frieze, the portico's ceiling beneath; the frieze's triglyphs over every column and bay
  box(k.snow, station, front, back, P.top, 15.6, -30.5, 30.5, COL.stone, { faces: { '-y': COL.soffit } })
  box(k.snow, station, front - 0.05, front, 14.68, 14.78, -30.5, 30.5, COL.stoneLight, { skip: '+a' })
  for (let j = -11; j <= 11; j++) {
    const v = j * (P.pitch / 2)
    if (Math.abs(v) < 1.4) continue // the clock
    box(k.snow, station, front - 0.07, front, 14.78, 15.6, v - 0.28, v + 0.28, COL.triglyph, { skip: '+a' })
  }
  // the cornice, projecting
  box(k.snow, station, 232.9, back, 15.6, P.ent, -30.9, 30.9, COL.stoneLight, { faces: { '-y': COL.stoneShade } })
  // attics over the two end bays only, each with a wreath; none over the centre, so the treetop stays in view (§4.7)
  for (const s of [-1, 1]) {
    const v0 = s > 0 ? 22.8 : -30.9, v1 = s > 0 ? 30.9 : -22.8
    box(k.snow, station, 233.2, back, P.ent, 18.4, v0, v1, COL.stone, { skip: '-y' })
    box(k.snow, station, 233.05, back + 0.1, 18.4, P.attic, v0 - 0.15, v1 + 0.15, COL.stoneLight)
    box(k.snow, station, 233.1, 233.2, P.ent, 16.35, v0, v1, COL.stoneShade, { skip: '+a' })
    wreath(k.snow, 233.15, 17.25, s * 26.85)
  }
  // the clock, set into the entablature over the central bay: an emissive face in a stone surround
  const cu = 232.78, cy = 15.0, R = 1.0
  const ring = (r: number, u: number) => Array.from({ length: 25 }, (_, i) => S(u, cy + Math.sin((i / 24) * Math.PI * 2) * r, Math.cos((i / 24) * Math.PI * 2) * r))
  k.glow.face(ring(R, cu).slice(0, 24), COL.face, S(cu + 1, cy, 0), 1.6)
  strip(k.bare, ring(R, cu), ring(R + 0.2, cu), COL.stoneLight, S(cu + 1, cy, 0))
  // the drum's side runs back to the architrave's face (u 233.4), so from an angle the clock is set in, not floating
  strip(k.bare, ring(R + 0.2, cu), ring(R + 0.2, 233.4), COL.stoneShade, S(233.1, cy, 0))
  for (let h = 0; h < 12; h++) {
    const t = (h / 12) * Math.PI * 2, rr = 0.84
    const y = cy + Math.cos(t) * rr, v = Math.sin(t) * rr, w = h % 3 ? 0.035 : 0.06
    k.bare.face([S(cu - 0.02, y - w, v - w), S(cu - 0.02, y - w, v + w), S(cu - 0.02, y + w, v + w), S(cu - 0.02, y + w, v - w)], '#2a2420', S(cu + 1, y, v))
  }
  clocks.push({ pos: S(cu - 0.04, cy, 0), yaw: Math.atan2(-0.5, -Math.sqrt(3) / 2), r: R })
}

/** A snow-laden wreath on a wall facing −u: a ring of evergreen blobs and a red bow. */
function wreath(m: Mesh3, u: number, y: number, v: number) {
  const n = 12, R = 0.72, b = 0.2
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    const yy = y + Math.sin(t) * R, vv = v + Math.cos(t) * R
    box(m, station, u - 0.22, u, yy - b, yy + b, vv - b, vv + b, COL.wreath, { k: i % 2 ? 0.82 : 1, skip: '+a' })
  }
  box(m, station, u - 0.28, u - 0.05, y - R - 0.16, y - R + 0.16, v - 0.34, v + 0.34, COL.bow, { skip: '+a' })
  for (const s of [-1, 1]) box(m, station, u - 0.24, u - 0.08, y - R - 0.62, y - R - 0.12, v + s * 0.18 - 0.07, v + s * 0.18 + 0.07, COL.bow, { k: 0.85, skip: '+a' })
}

// ---- the waiting room -----------------------------------------------------------------------------------------------

/** The vault's height inside (heightfield of the main barrel and the two cross-barrels at the windows). */
function vaultIn(u: number, v: number) {
  const H = B.hall
  const half = (H.u1 - H.u0) / 2 - H.wall, cu = (H.u0 + H.u1) / 2
  const x = (u - cu) / half
  const main = H.spring + (H.crownIn - H.spring) * Math.sqrt(Math.max(0, 1 - x * x))
  const r = u < cu ? B.lunette.r : B.thermal.r
  return Math.max(main, H.spring + Math.sqrt(Math.max(0, r * r - v * v)))
}
function vaultOut(u: number, v: number) {
  const H = B.hall
  const half = (H.u1 - H.u0) / 2, cu = (H.u0 + H.u1) / 2
  const x = (u - cu) / half
  const main = H.spring + (H.crown - H.spring) * Math.sqrt(Math.max(0, 1 - x * x))
  const r = (u < cu ? B.lunette.r : B.thermal.r) + 0.7
  return Math.max(main, H.spring + Math.sqrt(Math.max(0, r * r - v * v)))
}

/** The vault's grid: columns along v, from end wall to end wall. */
const VAULT_M = 92

function vault({ k }: Part) {
  const H = B.hall
  const cu = (H.u0 + H.u1) / 2
  const N = 36, M = VAULT_M
  // u by equal angle round the barrel, so the coffers keep their shape up the curve
  const uIn = (i: number) => cu - ((H.u1 - H.u0) / 2 - H.wall) * Math.cos((Math.PI * i) / N)
  const uOut = (i: number) => cu - ((H.u1 - H.u0) / 2) * Math.cos((Math.PI * i) / N)
  const vIn = (j: number) => -(H.v - H.wall) + (2 * (H.v - H.wall) * j) / M
  const vOut = (j: number) => -H.v + (2 * H.v * j) / M
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < M; j++) {
      // inside: coffered, the cross-barrels plain
      const a0 = uIn(i), a1 = uIn(i + 1), b0 = vIn(j), b1 = vIn(j + 1)
      const um = (a0 + a1) / 2, vm = (b0 + b1) / 2
      const half = (H.u1 - H.u0) / 2 - H.wall
      const main = H.spring + (H.crownIn - H.spring) * Math.sqrt(Math.max(0, 1 - ((um - cu) / half) ** 2))
      const cross = vaultIn(um, vm) > main + 0.02
      const rib = i % 3 === 0 || j % 4 === 0
      const c = cross ? COL.cofferRib : rib ? COL.cofferRib : i % 3 === 1 && j % 4 === 2 ? COL.rosette : COL.coffer
      k.bare.face([S(a0, vaultIn(a0, b0), b0), S(a1, vaultIn(a1, b0), b0), S(a1, vaultIn(a1, b1), b1), S(a0, vaultIn(a0, b1), b1)], c, S(um, 40, vm))
      // outside: patinated copper with standing seams
      const c0 = uOut(i), c1 = uOut(i + 1), d0 = vOut(j), d1 = vOut(j + 1)
      k.snow.face([S(c0, vaultOut(c0, d0), d0), S(c1, vaultOut(c1, d0), d0), S(c1, vaultOut(c1, d1), d1), S(c0, vaultOut(c0, d1), d1)], COL.roof, S((c0 + c1) / 2, 0, (d0 + d1) / 2), j % 3 === 0 ? 0.88 : 1)
    }
  }
}

/** The ring of an arched window in a wall facing `dir` (±1 along u), between radius r and r + 0.7, with its soffit. */
function archRing(m: Mesh3, uFace: number, uBack: number, cy: number, r: number, color: string) {
  const n = 28
  const pt = (rr: number, u: number, i: number) => S(u, cy + Math.sin((Math.PI * i) / n) * rr, Math.cos((Math.PI * i) / n) * rr)
  const inner = Array.from({ length: n + 1 }, (_, i) => pt(r, uFace, i))
  const outer = Array.from({ length: n + 1 }, (_, i) => pt(r + 0.7, uFace, i))
  const innerB = Array.from({ length: n + 1 }, (_, i) => pt(r, uBack, i))
  strip(m, inner, outer, color, S(uBack, cy + r * 0.5, 0))
  strip(m, inner, innerB, COL.stoneShade, (i) => {
    const t = (Math.PI * (i + 0.5)) / n
    return S((uFace + uBack) / 2, cy + Math.sin(t) * (r + 2), Math.cos(t) * (r + 2))
  })
  // a band in the inner face's plane round the soffit's edge, facing the room: the vault meets the arch along a
  // polyline of its own (its grid runs along v), which leaves slivers along the arch and, at each springing, a
  // triangle where the grid's chord cuts across. The band closes both. It reaches one grid step past the arch, and the
  // vault hides all of it but what fills those gaps.
  const step = (2 * (B.hall.v - B.hall.wall)) / VAULT_M
  const seal = (rr: number) => Array.from({ length: n + 1 }, (_, i) => pt(rr, uBack, i))
  strip(m, seal(r - 0.02), seal(r + step + 0.05), COL.stoneShade, S(uFace, cy + r * 0.5, 0))
}

/** Glass in a semicircle (plus an optional rectangle below it) on the plane u, and Diocletian mullions. */
function archGlass(k: Buckets, u: number, cy: number, r: number, sill: number) {
  const n = 28
  const pts: Pt[] = [S(u, sill, r), ...Array.from({ length: n + 1 }, (_, i) => S(u, cy + Math.sin((Math.PI * i) / n) * r, Math.cos((Math.PI * i) / n) * r)), S(u, sill, -r)]
  if (sill >= cy - 1e-6) {
    pts.shift()
    pts.pop()
  }
  k.glass.face(pts, '#ffffff', S(u + 1, cy, 0))
  for (const s of [-1, 1]) {
    const v = (s * r) / 3
    bar(k.bare, S(u, sill, v), S(u, cy + Math.sqrt(r * r - v * v), v), 0.18, COL.bronze)
  }
  if (sill < cy - 1e-6) bar(k.bare, S(u, cy, -r), S(u, cy, r), 0.16, COL.bronze)
  const arcPts = Array.from({ length: 15 }, (_, i) => S(u, cy + Math.sin((Math.PI * i) / 14) * (r * 0.55), Math.cos((Math.PI * i) / 14) * (r * 0.55)))
  for (let i = 0; i + 1 < arcPts.length; i++) bar(k.bare, arcPts[i], arcPts[i + 1], 0.12, COL.bronze)
}

function hall({ k, solids }: Part) {
  const H = B.hall
  const vi = H.v - H.wall
  const door = (b: number, w: number, spring: number): Opening => ({ b0: b - w / 2, b1: b + w / 2, y0: FLOOR, y1: spring + w / 2, arch: true })
  // the front wall (under the portico): the main doors and two side doors
  wall(k.bare, station, H.u0, H.u0 + H.wall, FLOOR, H.spring, -vi, vi, [door(0, 4.4, 5.6), door(-10.4, 3.2, 4.6), door(10.4, 3.2, 4.6)], COL.stone, '-b +b')
  solids.push(...wallSolids(H.u0, H.u0 + H.wall, -vi, vi, [[-2.2, 2.2], [-12, -8.8], [8.8, 12]], 'front-wall'))
  // the concourse wall: a wide door under the departure board, two side doors and the thermal window's lower lights
  const tw = B.thermal
  const lintel = 5.2
  wall(k.bare, station, H.u1 - H.wall, H.u1, FLOOR, H.spring, -vi, vi, [{ b0: -2.6, b1: 2.6, y0: FLOOR, y1: lintel }, door(-10.4, 3.2, 4.6), door(10.4, 3.2, 4.6), { b0: -tw.r, b1: tw.r, y0: tw.sill, y1: H.spring }], COL.stone, '-b +b')
  // its colliders: the stretches between the doors, the end ones running on past the hall to the platforms' ends (the
  // concourse's back walls, yard.ts, drawn there with no colliders of their own), and one box over all three doors from
  // the middle one's lintel up, so nobody walks off the mezzanine through the wall above them. The side doors' arches
  // rise to 6.2, so the box caps them a metre low: a jump from the floor (head 4.3) stays under it, but a running jump
  // off a hall bench (its collider is 1.25 m tall) meets it at head 5.2. Opening them to their crowns takes a box over
  // the middle door and one over all three from 6.2: one collider more than Central's 110 has room for.
  const [vLo, vHi] = concourseEnds()
  solids.push(...wallSolids(H.u1 - H.wall, H.u1, vLo, vHi, [[-2.6, 2.6], [-12, -8.8], [8.8, 12]], 'concourse-wall'))
  solids.push(stationBox(H.u1 - H.wall, H.u1, lintel, H.spring, -12, 12, 'concourse-wall'))
  // the end walls: solid to the springing, then the gable round the end lunette
  const cu = (H.u0 + H.u1) / 2, half = (H.u1 - H.u0) / 2, Lr = B.lunette.r
  for (const s of [-1, 1]) {
    const v0 = s > 0 ? vi : -H.v, v1 = s > 0 ? H.v : -vi
    box(k.bare, station, H.u0, H.u1, FLOOR, H.spring, v0, v1, COL.stone)
    solids.push(stationBox(H.u0, H.u1, FLOOR, H.spring, v0, v1, 'end-wall'))
    const n = 28
    const pt = (rr: number, rise: number, v: number, i: number) => S(cu - Math.cos((Math.PI * i) / n) * rr, H.spring + Math.sin((Math.PI * i) / n) * rise, v)
    for (const v of [v0, v1]) {
      const ell = Array.from({ length: n + 1 }, (_, i) => pt(half, H.crown - H.spring, v, i))
      const cir = Array.from({ length: n + 1 }, (_, i) => pt(Lr, Lr, v, i))
      strip(k.bare, cir, ell, COL.stone, S(cu, H.spring + 4, (v0 + v1) / 2))
    }
    strip(k.bare, Array.from({ length: n + 1 }, (_, i) => pt(Lr, Lr, v0, i)), Array.from({ length: n + 1 }, (_, i) => pt(Lr, Lr, v1, i)), COL.stoneShade, (i) => {
      const t = (Math.PI * (i + 0.5)) / n
      return S(cu - Math.cos(t) * (Lr + 2), H.spring + Math.sin(t) * (Lr + 2), (v0 + v1) / 2)
    })
    // the end lunette's glass and mullions (built on a u-plane helper, so turn it: glass faces along v here)
    const gv = (v0 + v1) / 2
    const gpts = Array.from({ length: n + 1 }, (_, i) => pt(Lr, Lr, gv, i))
    k.glass.face(gpts, '#ffffff', S(cu, H.spring + 3, gv + 1))
    for (const du of [-Lr / 3, Lr / 3]) bar(k.bare, S(cu + du, H.spring, gv), S(cu + du, H.spring + Math.sqrt(Lr * Lr - du * du), gv), 0.18, COL.bronze)
  }
  // the lunette over the front doors and the thermal window over the concourse doors, framed where the vault's
  // cross-barrels meet the walls
  archRing(k.snow, H.u0, H.u0 + H.wall, H.spring, Lr, COL.stoneLight)
  archGlass(k, H.u0 + H.wall / 2, H.spring, Lr, H.spring)
  archRing(k.bare, H.u1, H.u1 - H.wall, H.spring, tw.r, COL.stoneLight)
  archGlass(k, H.u1 - H.wall / 2, H.spring, tw.r, tw.sill)
  // the cornice band inside, round all four walls (broken for the thermal window's lower lights)
  const cb0 = 10.3
  box(k.bare, station, H.u0 + H.wall, H.u0 + H.wall + 0.45, cb0, H.spring, -vi, vi, COL.stoneLight, { faces: { '-y': COL.stoneShade } })
  for (const [b0, b1] of [[-vi, -tw.r - 0.2], [tw.r + 0.2, vi]] as const) box(k.bare, station, H.u1 - H.wall - 0.45, H.u1 - H.wall, cb0, H.spring, b0, b1, COL.stoneLight, { faces: { '-y': COL.stoneShade } })
  for (const s of [-1, 1]) box(k.bare, station, H.u0 + H.wall + 0.45, H.u1 - H.wall - 0.45, cb0, H.spring, s > 0 ? vi - 0.45 : -vi, s > 0 ? vi : -vi + 0.45, COL.stoneLight, { faces: { '-y': COL.stoneShade } })
  // engaged Corinthian columns, eight on each long wall (the portico's column at 0.75 scale, a leafy capital)
  for (const v of [-25.4, -19.2, -13.0, -6.8, 6.8, 13.0, 19.2, 25.4]) {
    for (const u of [H.u0 + H.wall + 0.35, H.u1 - H.wall - 0.35]) corinthian(k.bare, u, v)
  }
}

/** The colliders of a wall with doorways: a box for each solid stretch, up to the springing. */
function wallSolids(u0: number, u1: number, v0: number, v1: number, doors: readonly (readonly [number, number])[], tag: string): Solid[] {
  const out: Solid[] = []
  let v = v0
  for (const [a, b] of [...doors].sort((p, q) => p[0] - q[0])) {
    if (a > v) out.push(stationBox(u0, u1, FLOOR, B.hall.spring, v, a, tag))
    v = b
  }
  if (v < v1) out.push(stationBox(u0, u1, FLOOR, B.hall.spring, v, v1, tag))
  return out
}

function corinthian(m: Mesh3, u: number, v: number) {
  const p = S(u, 0, v)
  const yaw = -Math.PI / 3
  const y0 = FLOOR
  box(m, station, u - 0.7, u + 0.7, y0, y0 + 0.25, v - 0.7, v + 0.7, COL.stoneShade, { skip: '-y' })
  round(m, p[0], p[2], y0 + 0.25, y0 + 0.47, 0.7, 0.64, 16, COL.stone, { yaw, caps: false })
  round(m, p[0], p[2], y0 + 0.47, 9.3, 0.6, 0.52, 16, COL.stone, { yaw, flute: 0.88, caps: false })
  round(m, p[0], p[2], 9.3, 10.05, 0.52, 0.8, 16, COL.leaf, { yaw, flute: 1.35, caps: false })
  box(m, station, u - 0.86, u + 0.86, 10.05, 10.3, v - 0.86, v + 0.86, COL.stoneLight)
}

function furniture({ k, solids }: Part) {
  // the departure board's panel: a bronze frame round a dark face. The train feature draws the board on it
  // (src/features/train/DepartureBoard.tsx), so with the feature off it stands blank
  {
    const { u, y, v, w, h } = BOARD
    box(k.bare, station, u - 0.1, u, y - h / 2 - 0.15, y + h / 2 + 0.15, v - w / 2 - 0.15, v + w / 2 + 0.15, COL.bronze, { skip: '+a' })
    k.bare.face([S(u - 0.11, y - h / 2, v - w / 2), S(u - 0.11, y - h / 2, v + w / 2), S(u - 0.11, y + h / 2, v + w / 2), S(u - 0.11, y + h / 2, v - w / 2)], '#0b0906', S(u, y, v))
  }
  // six rows of long, back-to-back oak benches either side of the central aisle
  for (const u of [244.6, 249.0, 253.4]) {
    for (const [v0, v1] of [[-20.5, -4.5], [4.5, 20.5]] as const) {
      for (const s of [-1, 1]) box(k.bare, station, s > 0 ? u + 0.08 : u - 0.52, s > 0 ? u + 0.52 : u - 0.08, 1.34, 1.41, v0, v1, COL.oak)
      box(k.bare, station, u - 0.05, u + 0.05, 1.41, 2.12, v0, v1, COL.oak, { k: 0.85 })
      box(k.bare, station, u - 0.09, u + 0.09, 2.12, 2.2, v0 - 0.05, v1 + 0.05, COL.oakDark)
      for (let v = v0; v <= v1 + 1e-6; v += (v1 - v0) / 4) box(k.bare, station, u - 0.55, u + 0.55, FLOOR, 1.34, v - 0.05, v + 0.05, COL.oakDark, { skip: '-y' })
      solids.push(stationBox(u - 0.55, u + 0.55, FLOOR, 2.2, v0, v1, 'bench'))
    }
  }
  // the booking office along the counter-clockwise end wall: eight brass grilles over a marble counter, lit behind
  const v0 = -B.hall.v + B.hall.wall, front = -25.6
  box(k.bare, station, 243, 257, FLOOR, 2.05, front - 0.15, front, COL.mahogany, { skip: '-y -b' })
  box(k.bare, station, 242.9, 257.1, 2.05, 2.12, front - 0.25, front + 0.12, COL.marble)
  box(k.bare, station, 243, 257, 3.1, 3.6, front - 0.15, front, COL.mahogany, { skip: '-b' })
  box(k.bare, station, 242.85, 257.15, 3.6, 3.78, v0, front + 0.12, COL.mahogany, { k: 0.8 })
  for (const u of [243, 257]) box(k.bare, station, u - 0.15, u + 0.15, FLOOR, 3.6, v0, front, COL.mahogany, { skip: '-y' })
  for (let i = 0; i < 8; i++) {
    const a = 243.15 + 1.75 * i, b = a + 1.6
    k.glow.face([S(a, 2.12, front - 0.1), S(b, 2.12, front - 0.1), S(b, 3.1, front - 0.1), S(a, 3.1, front - 0.1)], COL.lamp, S((a + b) / 2, 2.6, front - 1), 1.2)
    for (let j = 1; j < 6; j++) bar(k.bare, S(a + (j * 1.6) / 6, 2.12, front - 0.04), S(a + (j * 1.6) / 6, 3.1, front - 0.04), 0.035, COL.brass)
    bar(k.bare, S(a, 3.06, front - 0.04), S(b, 3.06, front - 0.04), 0.05, COL.brass)
    if (i < 7) box(k.bare, station, b, b + 0.15, 2.12, 3.1, front - 0.15, front, COL.mahogany)
  }
  solids.push(stationBox(242.85, 257.15, FLOOR, 3.78, v0, front + 0.12, 'booking-office'))
  // six hanging lanterns down the middle of the vault
  for (const v of [-23, -15.5, -7.5, 7.5, 15.5, 23]) {
    const p = S(250, 0, v)
    bar(k.bare, [p[0], 9.4, p[2]], [p[0], B.hall.crownIn, p[2]], 0.05, COL.bronze)
    round(k.bare, p[0], p[2], 9.0, 9.4, 0.5, 0.12, 8, COL.bronze)
    round(k.glow, p[0], p[2], 7.9, 9.0, 0.42, 0.42, 8, COL.lamp, { caps: false, k: 2.4 })
    round(k.bare, p[0], p[2], 7.6, 7.9, 0.1, 0.42, 8, COL.bronze)
  }
}

/** The building: everything square to the spoke. */
export function buildBuilding(part: Part) {
  floors(part)
  portico(part)
  hall(part)
  vault(part)
  furniture(part)
}
