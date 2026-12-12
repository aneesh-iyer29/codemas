/**
 * Codemas Central along the line (train.md §4.6, §5.4): the concourse floor and P1 as one level, the island platforms
 * P2 and P3 (stone copings, white lines, ends ramped to the bed so players may cross at grade), the glazed shed over
 * the concourse, P1, track 1 and P2 on lattice arch ribs, the four-faced hanging clock, the gallery footbridge from a
 * concourse mezzanine over tracks 1–3 to a stair tower beside the heritage platform, P3's cast-iron canopy and the
 * low boundary wall. Platforms, ribs and the wall are laid in the track frame, so they follow R(θ); the mezzanine,
 * the footbridge and its stairs are square to the spoke.
 */
import { B, concourseEnds, D, dAtU, FLOOR, G, S, sAtV, station, toUV, track, type Pt } from './frame'
import { arc3, at, bar, box, Mesh3, round, sweep } from './kit'
import { COL, type Part } from './building'
import { ramp, stationBox, trackBox, type Solid } from './solids'
import { trackCoords } from '../../../world/rail/route'

const T = (d: number, y: number, s: number): Pt => at(track, d, y, s)
const U = (u: number, y: number, v: number): Pt => at(station, u, y, v)

const C = {
  pave: ['#c4bdb0', '#bbb4a7'],
  concourse: ['#cfc8bb', '#c7c0b3'],
  coping: '#e3dccc',
  line: '#f6f3ea',
  brick: '#8a5a46',
  plinth: '#4f3d33',
  green: '#2f4a3f',
  planks: '#7a5a3c',
  glassSnow: '#f4f7fb',
  wallStone: '#b9b0a2',
  wallCap: '#d8d0c2',
  cream: '#efe5cf',
  valance: '#2f5d45',
}

/** Where the concourse's back wall (u 261, the hall's inner face) crosses the line's radial at s. */
const back = (s: number) => dAtU(s, B.concourse.u0)

type Strip = { d0: number | ((s: number) => number); d1: number; color: (j: number) => string }

/** A platform block d0..d1 (its inner edge may follow the concourse wall), s0..s1, from the bed to FLOOR. */
function platformBlock(m: Mesh3, s0: number, s1: number, strips: readonly Strip[], faces: { inner?: string; outer?: string }, segs: number) {
  const dv = (d: Strip['d0'], s: number) => (typeof d === 'number' ? d : d(s))
  const ds = (s1 - s0) / segs
  for (let j = 0; j < segs; j++) {
    const a = s0 + ds * j, b = a + ds
    for (const st of strips) m.face([T(dv(st.d0, a), FLOOR, a), T(st.d1, FLOOR, a), T(st.d1, FLOOR, b), T(dv(st.d0, b), FLOOR, b)], st.color(j), T((dv(st.d0, a) + st.d1) / 2, 0, (a + b) / 2))
    // the faces toward the tracks: brick over a dark plinth
    const dIn = dv(strips[0].d0, a), dIn1 = dv(strips[0].d0, b), dOut = strips[strips.length - 1].d1
    if (faces.inner) {
      m.face([T(dIn, 0.25, a), T(dIn1, 0.25, b), T(dIn1, FLOOR, b), T(dIn, FLOOR, a)], faces.inner, T(dOut, 0.5, (a + b) / 2))
      m.face([T(dIn, 0, a), T(dIn1, 0, b), T(dIn1, 0.25, b), T(dIn, 0.25, a)], C.plinth, T(dOut, 0.5, (a + b) / 2))
    }
    if (faces.outer) {
      m.face([T(dOut, 0.25, a), T(dOut, 0.25, b), T(dOut, FLOOR, b), T(dOut, FLOOR, a)], faces.outer, T(dIn, 0.5, (a + b) / 2))
      m.face([T(dOut, 0, a), T(dOut, 0, b), T(dOut, 0.25, b), T(dOut, 0.25, a)], C.plinth, T(dIn, 0.5, (a + b) / 2))
    }
  }
  // the ends ramp down to the bed over 4 m
  const dIn0 = dv(strips[0].d0, s0), dIn1 = dv(strips[0].d0, s1), dOut = strips[strips.length - 1].d1
  for (const [edge, far, dIn] of [[s0, s0 - 4, dIn0], [s1, s1 + 4, dIn1]] as const) {
    const c = T((dIn + dOut) / 2, -1, (edge + far) / 2)
    m.face([T(dIn, 0, far), T(dOut, 0, far), T(dOut, FLOOR, edge), T(dIn, FLOOR, edge)], C.pave[1], c)
    m.face([T(dIn, 0, far), T(dIn, 0, edge), T(dIn, FLOOR, edge)], C.brick, T(dOut, 0.3, edge))
    m.face([T(dOut, 0, far), T(dOut, 0, edge), T(dOut, FLOOR, edge)], C.brick, T(dIn, 0.3, edge))
  }
}

const _tc = { s: 0, d: 0 }
/** How far toward −d a chord box from s a to b, centred on the offset dm, sits at its middle: its sagitta (signed). */
function chordDip(a: number, b: number, dm: number) {
  const p = track(dm, 0, a, [0, 0, 0]), q = track(dm, 0, b, [0, 0, 0])
  trackCoords((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, _tc)
  return dm - _tc.d
}

/**
 * A platform's colliders: n chord boxes and a ramp at each end. Where the inner edge follows the concourse wall (`d0` a
 * function), the chord boxes stand `clear` m further off it than the wall's nearest point to each chord, less 0.3.
 *
 * A chord box's middle sits inside the arc (5 cm for P2's, which are about 12 m long), so an island's face on that side
 * would reach past its drawn coping toward the line: P2's toward track 1, P3's toward track 2, within the cars' 1.6 m
 * half-width, where a coach's footboards (|z| 1.55) ran through them. That face moves back by the dip, so every face
 * stays at or behind the drawn edge.
 */
function platformSolids(out: Solid[], s0: number, s1: number, d0: number | ((s: number) => number), d1: number, n: number, tag: string, clear = 0) {
  const ds = (s1 - s0) / n
  for (let j = 0; j < n; j++) {
    const a = s0 + ds * j - 0.05, b = s0 + ds * (j + 1) + 0.05
    let dIn = typeof d0 === 'number' ? d0 : Math.max(d0(a), d0(b)) - 0.3 + clear
    let dOut = d1
    if (typeof d0 === 'number') {
      const dip = chordDip(a, b, (dIn + dOut) / 2)
      if (dip > 0) dIn += dip
      else dOut += dip
    }
    out.push(trackBox(a, b, dIn, dOut, 0, FLOOR, tag))
  }
  for (const [edge, far] of [[s0, s0 - 4], [s1, s1 + 4]] as const) {
    let dIn = typeof d0 === 'number' ? d0 : d0(edge) - 0.3
    let dOut = d1
    if (typeof d0 === 'number') {
      const dip = chordDip(far, edge, (dIn + dOut) / 2)
      if (dip > 0) dIn += dip
      else dOut += dip
    }
    const dm = (dIn + dOut) / 2
    out.push(ramp(T(dm, 0, far), T(dm, FLOOR, edge), dOut - dIn, 0.5, `${tag}-ramp`))
  }
}

function platforms({ k, solids }: Part) {
  const [a, b] = S.p12
  const segs = 56
  const alt = (c: readonly string[]) => (j: number) => c[j % 2]
  // the concourse and P1: one level from the hall's wall to track 1's edge
  platformBlock(
    k.bare,
    a,
    b,
    [
      { d0: back, d1: D.p1[0], color: (j) => C.concourse[(j >> 1) % 2] },
      { d0: D.p1[0], d1: D.p1[1] - 0.7, color: alt(C.pave) },
      { d0: D.p1[1] - 0.7, d1: D.p1[1] - 0.6, color: () => C.line },
      { d0: D.p1[1] - 0.6, d1: D.p1[1], color: () => C.coping },
    ],
    { outer: C.brick },
    segs,
  )
  // the chord boxes stand clear of the straight back wall, their inner top edges at u 261.9 or more, and one strip 2.6 m
  // wide along the wall covers the floor there: a player walking along the wall (the capsule reaches u 261.81) meets
  // no edge level with the floor to wedge on between it and the wall
  platformSolids(solids, a, b, back, D.p1[1], 6, 'p1', 1.25)
  const [vLo, vHi] = concourseEnds()
  solids.push(stationBox(B.concourse.u0 - 0.05, B.concourse.u0 + 2.6, 0, FLOOR, vLo, vHi, 'concourse-strip'))
  const island = (d0: number, d1: number) => [
    { d0, d1: d0 + 0.6, color: () => C.coping },
    { d0: d0 + 0.6, d1: d0 + 0.7, color: () => C.line },
    { d0: d0 + 0.7, d1: d1 - 0.7, color: alt(C.pave) },
    { d0: d1 - 0.7, d1: d1 - 0.6, color: () => C.line },
    { d0: d1 - 0.6, d1, color: () => C.coping },
  ]
  platformBlock(k.bare, a, b, island(D.p2[0], D.p2[1]), { inner: C.brick, outer: C.brick }, segs)
  platformSolids(solids, a, b, D.p2[0], D.p2[1], 6, 'p2')
  const [c, d] = S.p3
  platformBlock(k.bare, c, d, island(D.p3[0], D.p3[1]), { inner: C.brick, outer: C.brick }, segs - 8)
  platformSolids(solids, c, d, D.p3[0], D.p3[1], 5, 'p3')
}

// ---- the shed ---------------------------------------------------------------------------------------------------------

/** The ribs' places across the line (track 1's v), clear of the spoke axis (the treetop sightline) and the footbridge. */
export const RIB_V = [-32.9, -28.3, -23.7, -19.1, -14.5, -9.9, -2.0, 2.0, 9.9, 14.5, 19.1, 23.7, 28.3, 32.9]
const RIB_N = 20

/** One rib's intrados and extrados as (d, y) points, springing from the hall's wall and from P2's column. */
function ribProfile(s: number) {
  const A: [number, number] = [back(s), B.shed.spring]
  const Cc: [number, number] = [D.shedFoot, B.shed.foot]
  const Bm: [number, number] = [(A[0] + Cc[0]) / 2 - 1.5, B.shed.apex]
  return { int: arc3(A, Bm, Cc, RIB_N), ext: arc3(A, Bm, Cc, RIB_N, 0.7) }
}

function shed({ k, clocks }: Part) {
  const ribs = RIB_V.map((v) => {
    const s = sAtV(v)
    return { s, ...ribProfile(s) }
  })
  for (const r of ribs) {
    const I = r.int.map(([d, y]) => T(d, y, r.s)), E = r.ext.map(([d, y]) => T(d, y, r.s))
    for (let i = 0; i < RIB_N; i++) {
      bar(k.bare, I[i], I[i + 1], 0.18, C.green)
      bar(k.bare, E[i], E[i + 1], 0.16, C.green)
      bar(k.bare, I[i], E[i + 1], 0.07, C.green)
      if (i % 2 === 0) bar(k.bare, I[i], E[i], 0.08, C.green)
    }
    bar(k.bare, I[RIB_N], E[RIB_N], 0.08, C.green)
    // the cast-iron column on P2 under the rib's foot
    const f = T(D.shedFoot, 0, r.s)
    round(k.bare, f[0], f[2], FLOOR, FLOOR + 0.4, 0.3, 0.2, 10, C.green)
    round(k.bare, f[0], f[2], FLOOR + 0.4, B.shed.foot - 0.3, 0.17, 0.17, 10, C.green, { caps: false })
    round(k.bare, f[0], f[2], B.shed.foot - 0.3, B.shed.foot, 0.2, 0.36, 10, C.green)
  }
  // purlins, glass and the snow lying on it, bay by bay
  const purl = [0, 3, 6, 8, 10, 12, 14, 17, RIB_N]
  for (let b = 0; b + 1 < ribs.length; b++) {
    const r0 = ribs[b], r1 = ribs[b + 1]
    const E0 = r0.ext.map(([d, y]) => T(d, y + 0.08, r0.s)), E1 = r1.ext.map(([d, y]) => T(d, y + 0.08, r1.s))
    for (const i of purl) bar(k.bare, T(r0.ext[i][0], r0.ext[i][1], r0.s), T(r1.ext[i][0], r1.ext[i][1], r1.s), 0.14, C.green)
    for (let i = 0; i < RIB_N; i++) k.glass.face([E0[i], E0[i + 1], E1[i + 1], E1[i]], '#ffffff', T(0, 0, (r0.s + r1.s) / 2))
    // snow on the gentler panes near the crown, a little more on some bays than others, and its underside, seen
    // through the glass from the platforms (from its own mesh, casting no shadow on the snow 1 cm above it)
    const lo = 6 + ((b * 5) % 3), hi = 13 - ((b * 7) % 3)
    for (let i = lo; i < hi; i++) {
      const lift = (p: Pt, h: number): Pt => [p[0], p[1] + h, p[2]]
      const pane = (h: number) => [lift(E0[i], h), lift(E0[i + 1], h), lift(E1[i + 1], h), lift(E1[i], h)]
      k.snow.face(pane(0.05), C.glassSnow, [E0[i][0], E0[i][1] - 5, E0[i][2]])
      k.under.face(pane(0.04), C.glassSnow, [E0[i][0], E0[i][1] + 5, E0[i][2]], 0.8)
    }
  }
  // the eaves beam along P2's columns and the wall plate along the hall
  const sA = ribs[0].s - 0.6, sB = ribs[ribs.length - 1].s + 0.6
  box(k.bare, track, D.shedFoot - 0.25, D.shedFoot + 0.25, B.shed.foot - 0.1, B.shed.foot + 0.4, sA, sB, C.green, { segs: 32 })
  const vw = toUV(...xz(T(back(sB), 0, sB))).v
  box(k.bare, station, B.concourse.u0, B.concourse.u0 + 0.45, B.shed.spring - 0.6, B.shed.spring + 0.15, -vw, vw, C.green)
  // the four-faced clock hanging over the concourse
  const cu = 266.8, cy = 8.6, h = 0.65
  // a cross beam between the two middle ribs, just under their intrados (y 14.06 at this u, v ±1.91)
  box(k.bare, station, cu - 0.2, cu + 0.2, 13.7, 14.02, -1.95, 1.95, C.green)
  // two rods, so the spoke axis (the treetop sightline, §4.7) stays clear between them
  for (const v of [-0.5, 0.5]) bar(k.bare, U(cu, 9.25, v), U(cu, 13.7, v), 0.05, C.green)
  box(k.bare, station, cu - h, cu + h, cy - h, cy + h, -h, h, C.green)
  round(k.bare, ...xz(U(cu, 0, 0)), cy + h, cy + h + 0.35, 0.5, 0.05, 8, C.green)
  const disc = (n: (t: number) => Pt) => Array.from({ length: 20 }, (_, i) => n((i / 20) * Math.PI * 2))
  const R = 0.5
  const faces: [Pt[], Pt, number][] = [
    [disc((t) => U(cu - h - 0.02, cy + Math.sin(t) * R, Math.cos(t) * R)), U(cu, cy, 0), Math.atan2(-0.5, -Math.sqrt(3) / 2)],
    [disc((t) => U(cu + h + 0.02, cy + Math.sin(t) * R, Math.cos(t) * R)), U(cu, cy, 0), Math.atan2(0.5, Math.sqrt(3) / 2)],
    [disc((t) => U(cu + Math.cos(t) * R, cy + Math.sin(t) * R, -h - 0.02)), U(cu, cy, 0), Math.atan2(Math.sqrt(3) / 2, -0.5)],
    [disc((t) => U(cu + Math.cos(t) * R, cy + Math.sin(t) * R, h + 0.02)), U(cu, cy, 0), Math.atan2(-Math.sqrt(3) / 2, 0.5)],
  ]
  for (const [pts, from, yaw] of faces) {
    k.glow.face(pts, COL.face, from, 1.5)
    const c = pts.reduce((acc, p) => [acc[0] + p[0] / pts.length, acc[1] + p[1] / pts.length, acc[2] + p[2] / pts.length] as Pt, [0, 0, 0] as Pt)
    // a touch proud of the face, as the portico clock's hands are
    clocks.push({ pos: [c[0] + Math.sin(yaw) * 0.02, c[1], c[2] + Math.cos(yaw) * 0.02], yaw, r: R })
  }
}

const xz = (p: Pt): [number, number] => [p[0], p[2]]

// ---- the gallery: mezzanine, footbridge, stairs ----------------------------------------------------------------------

/**
 * A straight stair square to the spoke, from (v0, y0) to (v1, y1), u0..u1 wide: masonry steps down to `base`, or with
 * `base` null open treads on two iron stringers, so a platform stays open beneath and along it.
 */
function stair(m: Mesh3, u0: number, u1: number, v0: number, y0: number, v1: number, y1: number, base: number | null, risers: number) {
  const rise = (y1 - y0) / risers, run = (v1 - v0) / (risers - 1)
  for (let i = 0; i < risers - 1; i++) {
    const va = v0 + run * i, vb = va + run
    const top = y0 + rise * (i + 1)
    const bottom = base ?? top - Math.abs(rise) - 0.1
    box(m, station, u0, u1, bottom, top, Math.min(va, vb), Math.max(va, vb), '#d9cfbd', { skip: base === null ? '' : '-y', faces: { '+y': '#e6ddcc' } })
  }
  if (base === null) for (const u of [u0 - 0.07, u1 + 0.07]) bar(m, U(u, y0 - 0.12, v0), U(u, y1 - 0.12, v1), 0.2, C.green)
}

/** A balustrade along a sloped or level line (world points at the walking surface), posts every ~1.2 m. */
function balustrade(m: Mesh3, p: Pt, q: Pt, h = 1.1) {
  const len = Math.hypot(q[0] - p[0], q[2] - p[2])
  const n = Math.max(1, Math.round(len / 1.2))
  const up = (a: Pt, y: number): Pt => [a[0], a[1] + y, a[2]]
  bar(m, up(p, h), up(q, h), 0.08, C.green)
  bar(m, up(p, 0.15), up(q, 0.15), 0.05, C.green)
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a: Pt = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
    bar(m, a, up(a, h), 0.05, C.green)
  }
}

function gallery({ k, solids }: Part) {
  const { deck, v0, v1, mezz } = G
  const dk = deck - 0.4
  // the mezzanine along the hall's wall, over the concourse doors, with a stair down at each end
  box(k.bare, station, mezz.u0, mezz.u1, dk, deck, -mezz.v, mezz.v, C.planks, { faces: { '-y': C.green, '+a': C.green } })
  solids.push(stationBox(mezz.u0, mezz.u1, dk, deck, -mezz.v, mezz.v, 'mezzanine'))
  balustrade(k.bare, U(mezz.u1 - 0.08, deck, -mezz.v), U(mezz.u1 - 0.08, deck, v0))
  balustrade(k.bare, U(mezz.u1 - 0.08, deck, v1), U(mezz.u1 - 0.08, deck, mezz.v))
  solids.push(stationBox(mezz.u1 - 0.2, mezz.u1, deck, deck + 1.1, -mezz.v, v0, 'mezzanine-rail'), stationBox(mezz.u1 - 0.2, mezz.u1, deck, deck + 1.1, v1, mezz.v, 'mezzanine-rail'))
  // its four iron posts have no colliders (central-notes.md decision 14: Central's 110 are spent)
  for (const v of [-mezz.v, -4, 4, mezz.v]) {
    const p = U(mezz.u1 - 0.2, 0, v)
    round(k.bare, p[0], p[2], FLOOR, dk, 0.13, 0.13, 8, C.green, { caps: false })
  }
  for (const s of [-1, 1]) {
    const su0 = mezz.u0 + 0.2, su1 = mezz.u0 + 2.2
    stair(k.bare, su0, su1, s * mezz.v, deck, s * mezz.stairTo, FLOOR, FLOOR, 28)
    const mid = (su0 + su1) / 2
    // the flight's slab is 1 m thick (1.17 m deep under its steps). Over the masonry's top at the flight's top end it
    // leaves 1.38 m, less than a capsule's 1.76: a 0.5 m slab left 1.97, and a running jump off a hall bench through a
    // side door landed there, inside the steps (the review's bench jump). At 0.8 a walker can perch on the masonry's edge
    solids.push(ramp(U(mid, FLOOR, s * mezz.stairTo), U(mid, deck, s * mezz.v), su1 - su0, 1.0, 'mezzanine-stair'))
    // the masonry under it, solid from the floor to 2.5 m up as far as the flight is 2.6 m over the floor. A jump (1.56 m
    // and the controller's 0.75 m step) can't reach its top, and past its end the ramp's own slab leaves less headroom
    // than a player needs, so nobody stands inside the steps
    const baseTop = FLOOR + 2.5
    const vb = mezz.stairTo - (baseTop + 0.1 - FLOOR) * ((mezz.stairTo - mezz.v) / (deck - FLOOR))
    solids.push(stationBox(su0, su1, FLOOR, baseTop, s > 0 ? mezz.v : -vb, s > 0 ? vb : -mezz.v, 'mezzanine-stair-base'))
    balustrade(k.bare, U(su1 + 0.08, deck, s * mezz.v), U(su1 + 0.08, FLOOR + 0.18, s * mezz.stairTo))
    solids.push(ramp(U(su1 + 0.08, FLOOR + 1.1, s * mezz.stairTo), U(su1 + 0.08, deck + 1.1, s * mezz.v), 0.15, 1.1, 'mezzanine-stair-rail'))
  }
  // the footbridge: deck, lattice girders with an opening where each platform stair arrives, a roof
  const u0 = mezz.u1, u1 = G.end
  box(k.bare, station, u0, u1, dk, deck, v0, v1, C.planks, { faces: { '-y': C.green } })
  solids.push(stationBox(u0, u1, dk, deck, v0, v1, 'footbridge'))
  const stairs: [number, number][] = [
    [279.35 + D.p2[0] + 3.0, 279.35 + D.p2[0] + 5.0],
    [279.35 + D.p3[0] + 2.15, 279.35 + D.p3[0] + 4.15],
  ]
  const towerU0 = u1 - 1.6
  for (const [side, w0, w1] of [[-1, v0 - 0.25, v0], [1, v1, v1 + 0.25]] as const) {
    box(k.bare, station, u0, u1, deck - 0.65, deck, w0, w1, C.green)
    box(k.bare, station, u0, u1 + 0.2, 8.05, 8.25, w0, w1, C.green)
    // the parapet and lattice, broken where a stair arrives (the −v side) or leaves (the tower, the +v side)
    const gaps = side < 0 ? stairs : ([[towerU0, u1]] as [number, number][])
    let ua = u0
    for (const [ga, gb] of [...gaps, [u1, u1] as [number, number]]) {
      if (ga > ua + 0.1) {
        box(k.bare, station, ua, ga, deck, deck + 1.15, w0, w1, C.green, { faces: { '+y': C.cream } })
        const n = Math.max(1, Math.round((ga - ua) / 1.5))
        const vm = (w0 + w1) / 2
        for (let i = 0; i < n; i++) {
          const a = ua + ((ga - ua) * i) / n, b = ua + ((ga - ua) * (i + 1)) / n
          bar(k.bare, U(a, deck + 1.15, vm), U(a, 8.05, vm), 0.1, C.green)
          bar(k.bare, U(a, i % 2 ? 8.05 : deck + 1.15, vm), U(b, i % 2 ? deck + 1.15 : 8.05, vm), 0.07, C.green)
        }
        bar(k.bare, U(ga, deck + 1.15, vm), U(ga, 8.05, vm), 0.1, C.green)
        solids.push(stationBox(ua, ga, deck, 8.25, w0, w1, 'footbridge-side'))
      }
      ua = gb
    }
  }
  // the roof: covered by the shed's glass as far as P2's outer edge, snowy beyond it
  const shedEnd = 279.35 + D.p2[1] - 0.6
  for (const [ra, rb, m] of [[u0, shedEnd, k.bare], [shedEnd, u1 + 0.4, k.snow]] as const) {
    for (const s of [-1, 1]) {
      const eave = s < 0 ? v0 - 0.45 : v1 + 0.45, ridge = (v0 + v1) / 2
      const p = [U(ra, 8.25, eave), U(rb, 8.25, eave), U(rb, 8.85, ridge), U(ra, 8.85, ridge)]
      m.face(p, C.green, U((ra + rb) / 2, 0, ridge), 0.9)
      k.bare.face(p.map((q) => [q[0], q[1] - 0.1, q[2]] as Pt), C.green, U((ra + rb) / 2, 20, ridge), 0.7)
    }
  }
  // the stairs from P2 and P3 up to the footbridge's −v side, each with a landing
  for (const [sa, sb] of stairs) {
    const top = v0 - 1.8
    stair(k.bare, sa, sb, top, deck, top - 8.4, FLOOR, null, 28)
    box(k.bare, station, sa, sb, dk, deck, top, v0, C.planks, { faces: { '-y': C.green } })
    const mid = (sa + sb) / 2
    solids.push(ramp(U(mid, FLOOR, top - 8.4), U(mid, deck, top), sb - sa, 0.5, 'platform-stair'), stationBox(sa, sb, dk, deck, top, v0, 'platform-stair-landing'))
    for (const u of [sa - 0.08, sb + 0.08]) {
      balustrade(k.bare, U(u, FLOOR + 0.18, top - 8.4), U(u, deck, top))
      balustrade(k.bare, U(u, deck, top), U(u, deck, v0))
      // the landing's rails only: stepping off a stair's side lands on the platform, and the props need the colliders
      solids.push(stationBox(u - 0.075, u + 0.075, deck, deck + 1.1, top, v0, 'landing-rail'))
    }
  }
  // the stair tower beside the heritage platform's buffer stops: corner posts, and the stair down along +v
  for (const [u, v] of [[towerU0 + 0.1, v0 + 0.1], [u1 - 0.1, v0 + 0.1], [towerU0 + 0.1, v1 - 0.1], [u1 - 0.1, v1 - 0.1]] as const) {
    const p = U(u, 0, v)
    round(k.bare, p[0], p[2], 0, dk, 0.18, 0.18, 8, C.green)
  }
  const tv1 = v1 + 9.6
  stair(k.bare, towerU0, u1, v1, deck, tv1, 0, null, 33)
  const tm = (towerU0 + u1) / 2
  solids.push(ramp(U(tm, 0, tv1), U(tm, deck, v1), u1 - towerU0, 0.5, 'tower-stair'))
  for (const u of [towerU0 - 0.08, u1 + 0.08]) {
    balustrade(k.bare, U(u, deck, v1), U(u, 0.18, tv1))
    solids.push(ramp(U(u, 1.1, tv1), U(u, deck + 1.1, v1), 0.15, 1.1, 'tower-stair-rail'))
  }
  box(k.bare, station, u1, u1 + 0.15, deck, deck + 1.15, v0, v1, C.green)
  solids.push(stationBox(u1, u1 + 0.15, deck, 8.25, v0 - 0.25, v1, 'footbridge-end'))
}

// ---- P3's canopy, the boundary wall, the concourse's back wall -------------------------------------------------------

function canopy({ k }: Part) {
  const mid = (D.p3[0] + D.p3[1]) / 2
  const e0 = D.p3[0] + 0.5, e1 = D.p3[1] - 0.5
  const eave = 4.15, ridge = 4.75
  for (const [va, vb] of [[-29, -7.5], [9.5, 29]] as const) {
    const sa = sAtV(va), sb = sAtV(vb)
    const segs = Math.max(2, Math.round((sb - sa) / 2))
    sweep(k.snow, track, [[e0, eave], [mid, ridge], [mid, ridge + 0.12], [e0, eave + 0.12]], sa, sb, C.valance, segs)
    sweep(k.snow, track, [[mid, ridge], [e1, eave], [e1, eave + 0.12], [mid, ridge + 0.12]], sa, sb, C.valance, segs)
    // fretted valance boards along both eaves
    const n = Math.round((sb - sa) / 0.6)
    for (let i = 0; i < n; i++) {
      const a = sa + ((sb - sa) * i) / n, b = sa + ((sb - sa) * (i + 1)) / n
      const col = i % 2 ? C.cream : C.valance
      for (const d of [e0, e1]) box(k.bare, track, d - 0.05, d + 0.05, i % 2 ? eave - 0.4 : eave - 0.28, eave, a, b, col)
    }
    // the cast-iron columns and their brackets
    for (let s = sa + 3; s < sb - 1; s += 5.5) {
      const p = T(mid, 0, s)
      round(k.bare, p[0], p[2], FLOOR, FLOOR + 0.35, 0.26, 0.16, 8, C.valance)
      round(k.bare, p[0], p[2], FLOOR + 0.35, eave - 0.1, 0.13, 0.13, 8, C.valance, { caps: false })
      for (const d of [e0, e1]) bar(k.bare, T(mid, eave - 1.0, s), T(d, eave - 0.02, s), 0.08, C.valance)
    }
  }
}

function boundary({ k, solids }: Part) {
  const [a, b] = S.p12
  box(k.snow, track, D.wall, D.wall + 0.5, 0, 1.2, a, b, C.wallStone, { segs: 30, skip: '-y' })
  box(k.snow, track, D.wall - 0.08, D.wall + 0.58, 1.2, 1.32, a - 0.08, b + 0.08, C.wallCap, { segs: 30 })
  const n = 5
  for (let j = 0; j < n; j++) solids.push(trackBox(a + ((b - a) * j) / n, a + ((b - a) * (j + 1)) / n, D.wall - 0.08, D.wall + 0.58, 0, 1.32, 'boundary-wall'))
}

/** The concourse's back wall past the hall's ends, to the platforms' ends. Its colliders are the concourse wall's end
 * stretches (building.ts), which run on to here. */
function backWall({ k }: Part) {
  const H = B.hall
  for (const vEnd of concourseEnds()) {
    const lo = Math.min(Math.sign(vEnd) * H.v, vEnd), hi = Math.max(Math.sign(vEnd) * H.v, vEnd)
    box(k.bare, station, H.u1 - H.wall, H.u1, FLOOR, H.spring, lo, hi, COL.stone)
  }
}

/** Ornamental iron gateways between the concourse and P1 (§5.4): two posts and a scrolled arch each, open, and thin
 * enough to need no colliders. */
function gates({ k }: Part) {
  const d = D.p1[0], half = 1.6, top = FLOOR + 2.9, crown = FLOOR + 3.5, n = 12
  for (const v of [-18, 0, 18]) {
    const s = sAtV(v, d)
    for (const e of [-half, half]) {
      const p = T(d, 0, s + e)
      round(k.bare, p[0], p[2], FLOOR, FLOOR + 0.3, 0.16, 0.12, 8, C.green)
      round(k.bare, p[0], p[2], FLOOR + 0.3, top, 0.08, 0.08, 8, C.green, { caps: false })
      round(k.bare, p[0], p[2], top, top + 0.28, 0.12, 0.03, 8, C.green)
    }
    const outer = arc3([s - half, top], [s, crown], [s + half, top], n)
    const inner = arc3([s - half, top - 0.35], [s, crown - 0.3], [s + half, top - 0.35], n)
    const W = (q: [number, number]) => T(d, q[1], q[0])
    for (let i = 0; i < n; i++) {
      bar(k.bare, W(outer[i]), W(outer[i + 1]), 0.07, C.green)
      bar(k.bare, W(inner[i]), W(inner[i + 1]), 0.05, C.green)
      if (i % 2) bar(k.bare, W(inner[i]), W(outer[i]), 0.035, C.green)
    }
    const c = T(d, 0, s)
    round(k.bare, c[0], c[2], crown + 0.02, crown + 0.26, 0.11, 0.02, 6, COL.brass)
  }
}

/** Everything along the line. */
export function buildYard(part: Part) {
  platforms(part)
  gates(part)
  shed(part)
  gallery(part)
  canopy(part)
  boundary(part)
  backWall(part)
}
