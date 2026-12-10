/**
 * One-off builds of the Granite Badlands, each modelled in its own local frame (y = 0 on the ground, +z its
 * front) and merged into one or two meshes. Each returns the built geometry and its colliders (local frame).
 */
import * as THREE from 'three'
import { Asm, C, type ColorFn, mixInto, rand, strata, type V3 } from './asm'
import { roughen } from '../../materials'
import { graniteBlock, graniteFn } from './monument'
import { PAL } from './props'

/**
 * Collider in a landmark's local frame (box: half-extents, optional yaw; cyl: radius + half-height). One marked
 * `offRail` is left out unless clear of the rail corridor by 6 m past its reach (layout's worldCols).
 */
export type LShape = (
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number }
  | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
  | { kind: 'ball'; x: number; y: number; z: number; r: number }
) & { offRail?: boolean }
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0): LShape => ({ kind: 'box', x, y, z, hx, hy, hz, ry })
const cyl = (x: number, y: number, z: number, r: number, hh: number): LShape => ({ kind: 'cyl', x, y, z, r, hh })
const ball = (x: number, y: number, z: number, r: number): LShape => ({ kind: 'ball', x, y, z, r })

const rockStrata = (seed = 0) => strata('#a39189', '#6f625c', '#c2b3a8', 1.4, seed)
const warmStrata = (seed = 0) => strata('#c4a088', PAL.ochreDk, PAL.graniteLt, 1.1, seed)

// ---------------------------------------------------------------------------------------------------------

/**
 * Trailhead gate over the path: two tall log posts, a crossbeam with a hanging sign, a bighorn skull on top. The
 * sign hangs high (bottom at 7.5 m) so the carved faces on the skyline stay in view through the gate.
 */
export function gate() {
  const a = new Asm()
  for (const s of [-1, 1]) {
    a.cyl(0.3, 0.4, 10.1, PAL.timber, [s * 4.3, 4.75, 0], 0, 8)
    a.beam([s * 4.3, 7.4, 0], [s * 2.8, 9.15, 0], 0.15, PAL.timberDk, 6)
    for (let i = 0; i < 5; i++) a.rock([0.7 - i * 0.07, 0.45, 0.6], i % 2 ? PAL.granite : PAL.graniteLt, [s * 4.3 + Math.cos(i * 1.3) * 0.7, 0.2, Math.sin(i * 1.3) * 0.7], i, 30 + i, 0)
    // lantern hanging on the inner face of each post
    a.at([s * 3.85, 3.4, 0.3], 0, () => {
      a.box(0.22, 0.05, 0.22, PAL.ironDk, [0, 0.17, 0])
      a.box(0.15, 0.24, 0.15, PAL.lantern, [0, 0, 0], 0, { glow: true, intensity: 3 })
      a.box(0.22, 0.05, 0.22, PAL.ironDk, [0, -0.14, 0])
    })
    // a wagon wheel leaning on the outer side
    wheel(a, [s * 5.0, 0.72, 0.3], [0, s * 1.2, s * 0.25], 0.72, '#8a5a3a')
  }
  a.beam([-5.4, 9.25, 0], [5.4, 9.25, 0], 0.32, PAL.timber, 8)
  for (const x of [-2.4, 2.4]) a.beam([x, 9.0, 0], [x, 8.5, 0], 0.025, PAL.ironDk, 3)
  a.box(6.0, 1.0, 0.16, PAL.timberLt, [0, 8.05, 0])
  a.box(6.2, 0.12, 0.2, PAL.timberDk, [0, 8.58, 0])
  a.box(6.2, 0.12, 0.2, PAL.timberDk, [0, 7.53, 0])
  // bighorn skull on top
  a.blob([0.32, 0.28, 0.42], PAL.white, [0, 9.75, 0.1], 0, 1)
  for (const s of [-1, 1]) a.torus(0.32, 0.09, Math.PI * 1.5, '#d8c7a0', [s * 0.32, 9.85, 0], [0, s * 0.3 + Math.PI / 2, 0.3], [5, 10])
  return { built: a.build(), cols: [cyl(-4.3, 4.8, 0, 0.5, 4.8), cyl(4.3, 4.8, 0, 0.5, 4.8)] }
}

/** A spoked wooden wagon wheel (radius r) in the local xy plane, then placed/rotated. */
function wheel(a: Asm, pos: V3, rot: V3, r: number, color: string) {
  a.at(pos, rot, () => {
    a.torus(r, 0.06, Math.PI * 2, color, [0, 0, 0], 0, [4, 16])
    a.cyl(0.11, 0.11, 0.2, PAL.ironDk, [0, 0, 0], [Math.PI / 2, 0, 0], 8)
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2
      a.bar([0, 0, 0], [Math.cos(t) * r, Math.sin(t) * r, 0], 0.05, 0.04, color)
    }
  })
}

/**
 * A plank footbridge over the frozen trickle at the bottom of the ford (deck along local z, `len` m long): two log
 * stringers on rubble abutments, a deck of rough planks 0.45 m above the wash floor (origin), sloping end boards,
 * and pole railings.
 */
export function plankBridge(len: number) {
  const a = new Asm()
  const r = rand(91)
  const half = len / 2, deck = 0.45
  // rubble abutments at both ends
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) a.rock([0.62 + r() * 0.2, 0.36, 0.55], i % 2 ? PAL.granite : PAL.graniteDk, [-1.9 + i * 0.76, 0.12, s * (half - 0.5) + (r() - 0.5) * 0.4], r() * 3, 200 + i, 0)
  // two log stringers
  for (const x of [-1.15, 1.15]) a.cyl(0.19, 0.21, len + 0.4, PAL.bark, [x, deck - 0.28, 0], [Math.PI / 2, 0, 0], 7)
  // the deck: rough planks, a little askew
  for (let z = -half + 0.25, i = 0; z < half - 0.1; z += 0.43, i++) a.box(3.0 + (r() - 0.5) * 0.25, 0.08, 0.37, i % 3 === 0 ? PAL.timberLt : i % 3 === 1 ? PAL.timber : PAL.weathered, [(r() - 0.5) * 0.08, deck - 0.04, z], [0, (r() - 0.5) * 0.06, 0])
  // sloping end boards down to the floor
  for (const s of [-1, 1]) a.bar([0, deck - 0.06, s * (half - 0.1)], [0, 0.02, s * (half + 1.5)], 2.6, 0.08, PAL.timber)
  // pole railings on stout posts
  for (const x of [-1.6, 1.6]) {
    for (let i = 0; i <= 3; i++) a.post(0.13, 1.05, 0.13, PAL.timberDk, [x, deck - 0.1, -half + 0.35 + (i * (len - 0.7)) / 3])
    a.beam([x, deck + 0.88, -half + 0.3], [x, deck + 0.92, half - 0.3], 0.065, PAL.timberLt, 5)
    a.beam([x, deck + 0.45, -half + 0.3], [x, deck + 0.43, half - 0.3], 0.045, PAL.timber, 5)
  }
  // icicles along the stringers' undersides
  for (let i = 0; i < 9; i++) a.cone(0.045, 0.26 + r() * 0.2, '#dff1fb', [(i % 2 ? -1.15 : 1.15), deck - 0.6, -half + 1 + i * ((len - 2) / 8)], [Math.PI, 0, 0], 4)
  // the deck, and a half-height step under each end board so the deck is never more than a short step up
  return { built: a.build(), cols: [box(0, deck / 2, 0, 1.5, deck / 2, half), box(0, deck / 4 - 0.15, half + 0.75, 1.4, deck / 4 + 0.15, 0.75), box(0, deck / 4 - 0.15, -half - 0.75, 1.4, deck / 4 + 0.15, 0.75)] }
}

/**
 * A natural arch of warm banded granite spanning `span` m between its feet (along local x), `rise` m tall. The span
 * is a thick, flattened band that flares into broad buttress legs standing in talus; the whole thing (legs, span and
 * rubble) is one strata family. Its legs stand on the ground at y = 0; `under` m below lies the floor it spans.
 */
export function naturalArch(span: number, rise: number, under = 0) {
  const a = new Asm()
  const fam = (seed: number) => strata('#c09c86', '#8f6d5b', '#ddc4ae', 1.15, seed)
  const rr = rand(64)
  // rubble fallen from the span, lying on the floor below
  if (under > 0.5) for (let i = 0; i < 7; i++) a.rock([0.9 + rr() * 1.2, 0.6 + rr() * 0.5, 0.8 + rr()], fam(i + 7), [(rr() - 0.5) * 6, -under + 0.2, (rr() - 0.5) * 8], rr() * 3, 70 + i, 1)
  const half = span / 2
  // the span: one band swept along a flattened curve, its ends running down into the legs
  {
    const N = 34, M = 12
    const pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= N; i++) {
      const t = -0.14 + (i / N) * (Math.PI + 0.28)
      const st = Math.sin(t)
      const cx = -Math.cos(t) * half * 1.02, cy = Math.sign(st) * Math.pow(Math.abs(st), 0.7) * rise
      let tx = Math.sin(t) * half, ty = Math.cos(t) * rise * 0.7 * Math.pow(Math.max(0.05, Math.abs(st)), -0.3)
      const tl = Math.hypot(tx, ty)
      tx /= tl
      ty /= tl
      const nx = -ty, ny = tx
      const edge = 1 - Math.max(0, st)
      const th = 1.6 + 2.4 * edge * edge, w = 2.4 + 1.9 * edge + 0.3 * Math.sin(i * 1.3)
      for (let k = 0; k < M; k++) {
        const a2 = (k / M) * Math.PI * 2
        const c = Math.cos(a2), s2 = Math.sin(a2)
        const sq = 1 / Math.max(Math.abs(c), Math.abs(s2)) ** 0.6
        const u = c * sq * th, v = s2 * sq * w
        pos.push(cx + nx * u, cy + ny * u + th * 0.15, v)
      }
    }
    for (let i = 0; i < N; i++)
      for (let k = 0; k < M; k++) {
        const a0 = i * M + k, a1 = i * M + ((k + 1) % M), b0 = a0 + M, b1 = a1 + M
        idx.push(a0, b0, a1, a1, b0, b1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    const rg = roughen(g, 0.6, 0.55, 61)
    rg.deleteAttribute('normal') // faceted, like the rest of the rock
    a.add(rg, fam(2), {})
  }
  // buttress legs: broad flared masses at each foot, standing in a skirt of talus
  for (const s of [-1, 1]) {
    const g = roughen(new THREE.CylinderGeometry(2.6, 4.6, 9, 9, 4), 0.55, 0.42, 80 + s)
    g.deleteAttribute('normal')
    a.add(g, fam(s + 3), { pos: [s * (half + 0.4), 1.3, 0], scale: [1.15, 1, 1.05], rot: [0, 0.3 * s, s * 0.08] })
    a.rock([3.4, 2.2, 3.8], fam(3), [s * (half + 4.4), 0.3, 1.6], 1.1, 84 + s, 1)
    a.rock([2.4, 1.6, 2.8], fam(5), [s * (half + 3.4), 0.2, -3.4], 2.1, 86 + s, 1)
    for (let i = 0; i < 6; i++) a.rock(0.5 + rr() * 0.6, fam(9 + i), [s * (half + 2 + rr() * 5), 0.05, (rr() - 0.5) * 9], rr() * 3, 88 + i, 0)
  }
  return { built: a.build(), cols: [cyl(-half - 0.4, 3.0, 0, 4.2, 3.0), cyl(half + 0.4, 3.0, 0, 4.2, 3.0), cyl(-half - 4.4, 1, 1.6, 2.8, 1.2), cyl(half + 4.4, 1, 1.6, 2.8, 1.2)] }
}

/** The balanced rock: a big boulder perched on a narrow pedestal (~12 m). */
export function balancedRock() {
  const a = new Asm()
  a.rock([4.4, 1.6, 3.8], rockStrata(1), [0, 0.3, 0], 0, 91, 1)
  a.rock([2.4, 1.1, 2.0], rockStrata(2), [3.4, 0.2, 1.8], 1, 92, 1)
  const ped = new THREE.CylinderGeometry(0.85, 1.9, 6.8, 10, 8)
  const p = ped.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const pinch = 1 - 0.28 * Math.exp(-(((y - 1.8) / 1.4) ** 2)) // the waist erosion has carved
    p.setX(i, p.getX(i) * pinch)
    p.setZ(i, p.getZ(i) * pinch)
  }
  ped.computeVertexNormals()
  a.add(ped, warmStrata(4), { pos: [0, 4.4, 0] })
  a.rock([3.5, 2.6, 3.0], rockStrata(3), [0.5, 9.8, 0.2], [0.15, 0.6, -0.1], 93, 1)
  return { built: a.build(), cols: [cyl(0, 1.0, 0, 4.0, 1.1), cyl(0, 5, 0, 2.0, 4)] }
}

// ---------------------------------------------------------------------------------------------------------
// Quarry

/** A rock dome from a (roughened) sphere: scaled, placed, and its buried half squashed flat 1.6 m down (faceted). */
function knoll(g: THREE.BufferGeometry, pos: V3, scale: V3) {
  g.scale(...scale).translate(...pos)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -1.6) p.setY(i, -1.6)
  g.deleteAttribute('normal')
  return g
}

/**
 * Snow painted into the vertex colours of bare (snowless) parts: only near-level faces hold it, in patches, so the
 * quarry's cut faces, slopes and crown read as granite.
 */
function snowOnLedges(base: ColorFn, seed: number, level = 0.86): ColorFn {
  const snow = C('#eef0f5')
  return (p, n, out) => {
    base(p, n, out)
    if (n.y > level) out.lerp(snow, Math.min(1, (n.y - level) * 9) * (0.55 + 0.45 * Math.sin(p.x * 0.7 + seed) * Math.cos(p.z * 0.6 - seed)))
  }
}

/** The granite outcrop with three terraces cut into its front (+z), around a yard at the origin. */
export function quarryRock() {
  const a = new Asm()
  const r = rand(310)
  const cut = C('#ad9184'), cutDk = C('#8a7066'), fresh = C('#cdb4a5')
  const cutCol: ColorFn = (p, n, out) => {
    mixInto(out, cut, cutDk, 0.5 + 0.5 * Math.sin(p.x * 1.7 + p.y * 0.9))
    // the newest cuts low on each face are paler
    if (n.z > 0.6) out.lerp(fresh, 0.35 * (0.5 + 0.5 * Math.sin(p.x * 0.9 + 1.7)))
    if (n.y < -0.2) out.lerp(cutDk, 0.5)
  }
  const benchCol = snowOnLedges(cutCol, 3)
  const cutBlock = C(PAL.graniteCut)
  const blockCol = snowOnLedges((_p, _n, out) => out.copy(cutBlock), 5, 0.8)
  const levels = [
    { z0: -6, z1: -10.5, top: 3.0, w: 14 },
    { z0: -10.5, z1: -15, top: 6.0, w: 12 },
    { z0: -15, z1: -19.5, top: 8.8, w: 10 },
  ]
  const cols: LShape[] = []
  for (const L of levels) {
    const nb = Math.round((L.w * 2) / 4)
    for (let i = 0; i < nb; i++) {
      const x0 = -L.w + (i / nb) * L.w * 2, x1 = -L.w + ((i + 1) / nb) * L.w * 2
      const h = L.top + (r() - 0.5) * 0.5
      const zFront = L.z0 + (r() - 0.5) * 0.6
      const zBack = L.z1 - 6
      a.box(x1 - x0 - 0.06, h, zFront - zBack, benchCol, [(x0 + x1) / 2, h / 2, (zFront + zBack) / 2], 0, { bare: true })
      // drill marks down the cut face
      for (let k = 0; k < 2; k++) a.box(0.07, h * 0.8, 0.04, '#6f5d55', [x0 + 0.9 + k * (x1 - x0 - 1.8), h * 0.45, zFront + 0.02], 0, { bare: true })
    }
    cols.push(box(0, L.top / 2, (L.z0 + L.z1) / 2 - 3, L.w, L.top / 2, (L.z0 - L.z1 + 6) / 2))
    // loose blocks waiting on the ledge
    for (let k = 0; k < 3; k++) a.box(1.3 + r() * 0.6, 0.8 + r() * 0.3, 1 + r() * 0.4, blockCol, [-L.w + 2 + r() * (L.w * 2 - 4), L.top + 0.42, L.z1 + 1.6 + r()], r() * 0.5, { bare: true })
  }
  // the hill the quarry is cut into: a granite knoll with shoulders either side of the cut, snow only in patches
  const hillCol = snowOnLedges(strata('#b09484', '#836e63', '#cbb2a2', 0.55, 41), 7, 0.88)
  a.add(knoll(roughen(new THREE.IcosahedronGeometry(1, 4), 0.09, 2.3, 311), [0, -1.5, -27], [26, 14, 17]), hillCol, { bare: true })
  for (const s of [-1, 1]) a.add(knoll(roughen(new THREE.IcosahedronGeometry(1, 3), 0.11, 2.6, 312 + s), [s * 17, -1, -12], [9, 7.5, 10]), hillCol, { bare: true })
  // ... and the bare jointed granite the benches are being cut from
  const mass: [number, number, number, number, number, number][] = [
    [-10, 5.5, -22, 14, 11, 9], [7, 6.2, -23, 15, 12.4, 9], [-18, 3.6, -16, 6, 7, 6], [18, 3.4, -16, 6, 6.6, 6],
  ]
  mass.forEach(([x, y, z, sx, sy, sz], i) => {
    const g = graniteBlock(sx, sy + 1.6, sz, 120 + i * 3.1, { lump: 1.0, rib: 0.8, ribK: 0.9, top: 1.5, round: 0.9, cell: 1.1, lumpF: 0.34 })
    a.add(g, snowOnLedges(graniteFn(30 + i, 0.0), 11 + i), { pos: [x, Math.max(y, sy / 2 - 1.6) - 0.8, z], rot: [0, (r() - 0.5) * 0.5, 0], bare: true })
  })
  // a broken crown of jointed blocks breaking through the top of the knoll
  const crown: [number, number, number, number, number, number][] = [
    [-9, 9.5, -30, 7, 5, 6], [2, 10.8, -33, 8, 6, 6.5], [11, 9.2, -29, 6, 4.5, 5.5], [-3, 9.8, -24, 5, 4, 4.5], [-16, 6.5, -33, 5.5, 4, 5], [16, 6.2, -34, 5, 4, 5],
  ]
  crown.forEach(([x, y, z, sx, sy, sz], i) => {
    const g = graniteBlock(sx, sy, sz, 160 + i * 2.3, { lump: 0.7, rib: 0.6, ribK: 1.1, top: 0.6, round: 0.6, cell: 1.0, lumpF: 0.4 })
    a.add(g, snowOnLedges(graniteFn(50 + i, 0.04), 21 + i), { pos: [x, y, z], rot: [(r() - 0.5) * 0.25, r() * 3, (r() - 0.5) * 0.25], bare: true })
  })
  // (the knoll's back and flanks: boxes and two balls inside its 26 x 14 x 17 m dome, short of its rough flanks; the
  // low box fills between the balls and the back under body height)
  const knollCols: LShape[] = [box(-17, 3, -12, 8.5, 3, 9.5), box(17, 3, -12, 8.5, 3, 9.5), box(0, 6, -24, 15, 6, 6), box(0, 3.5, -33, 11, 3.5, 5.5), box(0, 0, -33, 14.5, 1.5, 5.5), ball(-16, -0.4, -27, 8.5), ball(16, -0.4, -27, 8.5)]
  // ... and round its back from flank to flank, 6 m deep boxes (x y z, half-extents, yaw) whose outer faces follow its
  // rough rock at body height, fitted to this mesh: about 0.3 m inside it, up to 1.9 m over the ground there (the rock
  // leans in as it rises). Short ones behind the right flank, clear of the rail's keep-out.
  const back: [number, number, number, number, number, number, number][] = [
    [-21.57, -0.6, -26.77, 4.85, 2, 3, 2.016], [-23.04, -0.7, -31.7, 2.6, 1.9, 3, 1.455], [-21.34, -0.7, -35.26, 3.52, 1.9, 3, 0.93],
    [-15.75, -0.8, -39.05, 5.5, 1.8, 3, 0.402], [-1.46, -0.9, -40.12, 11.04, 1.7, 3, -0.066], [12.63, -1.05, -36.41, 6.15, 1.55, 3, -0.6],
    [20.43, -0.9, -30.96, 4.22, 1.7, 3, -0.686], [22.22, -0.9, -26.79, 4.25, 1.7, 3, -1.643],
  ]
  for (const [x, y, z, hx, hy, hz, ry] of back) knollCols.push(box(x, y, z, hx, hy, hz, ry))
  // all of them kept clear of the rail corridor where the knoll stands (worldCols)
  for (const c of knollCols) cols.push({ ...c, offRail: true })
  return { built: a.build(), cols }
}

/** The derrick's fixed parts: mast, two stiff legs and sills, bull wheel, and the hoist engine house. */
export function derrickBase() {
  const a = new Asm()
  const H = 15
  a.post(0.45, H, 0.45, PAL.timberDk, [0, 0, 0])
  a.cone(0.4, 0.6, PAL.ironDk, [0, H + 0.3, 0], 0, 6)
  for (const ang of [Math.PI * 0.75, Math.PI * 1.25]) {
    const fx = Math.cos(ang) * 12, fz = Math.sin(ang) * 12
    a.bar([0, H - 0.6, 0], [fx, 0.3, fz], 0.32, 0.32, PAL.timber)
    a.bar([0, 0.25, 0], [fx, 0.25, fz], 0.36, 0.3, PAL.timberDk)
    a.box(1.3, 0.8, 1.3, PAL.graniteCut, [fx, 0.4, fz])
  }
  a.cyl(1.4, 1.4, 0.25, PAL.timberDk, [0, 0.9, 0], 0, 12)
  a.cyl(0.25, 0.25, 0.6, PAL.ironDk, [0, 1.2, 0], 0, 8)
  // hoist engine house with a lit window and a stovepipe
  a.at([5.5, 0, 5.5], -0.7, () => {
    a.box(3.6, 2.6, 3.0, PAL.timberLt, [0, 1.3, 0])
    a.box(4.0, 0.2, 3.6, PAL.timberDk, [0, 2.75, 0], [0, 0, 0.12])
    a.box(0.9, 0.7, 0.05, PAL.lantern, [0.6, 1.5, 1.52], 0, { glow: true, intensity: 2.6 })
    a.box(1.1, 0.9, 0.04, PAL.timberDk, [0.6, 1.5, 1.5])
    a.box(0.8, 1.8, 0.05, PAL.timberDk, [-0.9, 0.9, 1.52])
    a.cyl(0.16, 0.16, 2.0, PAL.ironDk, [1.2, 3.4, -0.6], 0, 8)
    a.cyl(1.4, 1.4, 0.08, PAL.ironDk, [-2.4, 0.9, 0], [0, 0, Math.PI / 2], 12)
  })
  return { built: a.build(), cols: [cyl(0, H / 2, 0, 0.5, H / 2), box(5.5, 1.3, 5.5, 1.9, 1.3, 1.6, -0.7)], top: H }
}

/** The swinging boom of the derrick (pivot at the origin = mast foot), with its cables and a hanging block. */
export function derrickBoom(mastTop: number) {
  const a = new Asm()
  const L = 17, ang = 0.6
  const tip: V3 = [0, 1.2 + Math.sin(ang) * L, Math.cos(ang) * L]
  a.bar([0, 1.2, 0.3], tip, 0.32, 0.32, PAL.timber)
  a.beam([0, mastTop - 0.4, 0], tip, 0.03, PAL.ironDk, 3)
  const hang = 4.5
  a.beam(tip, [tip[0], tip[1] - (tip[1] - hang), tip[2]], 0.025, PAL.ironDk, 3)
  a.box(0.6, 0.25, 0.3, PAL.ironDk, [tip[0], hang + 0.05, tip[2]])
  for (const s of [-1, 1]) a.beam([s * 0.25, hang, tip[2]], [s * 0.7, hang - 0.6, tip[2]], 0.02, PAL.ironDk, 3)
  a.box(1.8, 1.1, 1.3, PAL.graniteCut, [0, hang - 1.15, tip[2]])
  return a.build()
}

/** A small timber tool shed with a sign board (the quarry office). */
export function toolShed() {
  const a = new Asm()
  a.box(4.4, 2.8, 3.4, PAL.timberLt, [0, 1.4, 0])
  for (const s of [-1, 1]) a.box(5.0, 0.18, 2.3, PAL.timberDk, [0, 3.2, s * 0.95], [s * 0.42, 0, 0])
  a.box(1.0, 1.9, 0.05, PAL.timberDk, [-1.0, 0.95, 1.72])
  a.box(0.8, 0.6, 0.05, PAL.lantern, [0.9, 1.6, 1.72], 0, { glow: true, intensity: 2.4 })
  a.box(2.8, 0.55, 0.08, PAL.weathered, [0, 2.45, 1.74])
  return { built: a.build(), cols: [box(0, 1.4, 0, 2.2, 1.4, 1.7)] }
}

// ---------------------------------------------------------------------------------------------------------
// The mine

/** The mine portal set into a cliff behind it (−z): timber frame, dark adit, rock collar, a lantern. */
export function minePortal() {
  const a = new Asm()
  a.box(3.0, 3.1, 3.4, '#120d0b', [0, 1.55, -1.6], 0, { bare: true })
  for (const s of [-1, 1]) {
    a.post(0.38, 3.5, 0.38, PAL.timberDk, [s * 1.7, -0.1, 0.2])
    a.bar([s * 1.7, 0.3, 0.45], [s * 2.2, 3.2, -0.6], 0.25, 0.25, PAL.timber)
  }
  a.box(4.6, 0.42, 0.5, PAL.timberDk, [0, 3.55, 0.2])
  a.box(4.0, 0.3, 0.4, PAL.timber, [0, 3.95, 0.05])
  // sign board above the lintel
  a.box(3.4, 0.7, 0.1, PAL.timberLt, [0, 4.55, 0.3], [-0.1, 0, 0])
  // rock collar
  const collar: [number, number, number, number][] = [[-3.6, 1.6, 2.2, 2.4], [3.6, 1.5, 2.3, 2.2], [-2.2, 5.0, 2.4, 1.6], [2.4, 5.2, 2.5, 1.7], [0, 6.0, 3.0, 1.6], [-4.6, 4.0, 2.2, 2.6], [4.8, 4.2, 2.2, 2.5]]
  collar.forEach(([x, y, s, sy], i) => a.rock([s, sy, 2.2], rockStrata(i), [x, y, -1.0], i, 140 + i, 1))
  // the lantern
  a.beam([1.2, 3.35, 0.5], [1.2, 3.0, 0.5], 0.015, PAL.ironDk, 3)
  a.box(0.24, 0.05, 0.24, PAL.ironDk, [1.2, 2.98, 0.5])
  a.box(0.17, 0.26, 0.17, PAL.lantern, [1.2, 2.8, 0.5], 0, { glow: true, intensity: 3.4 })
  a.box(0.24, 0.05, 0.24, PAL.ironDk, [1.2, 2.64, 0.5])
  return { built: a.build(), cols: [box(-3.6, 2, -1, 1.6, 2, 1.6), box(3.6, 2, -1, 1.6, 2, 1.6), box(0, 1.6, -2.8, 1.6, 1.6, 0.4)] }
}

/** The tipple: a timber tower where ore carts are tipped down a chute into a bin, beside a spoil heap. */
export function tipple() {
  const a = new Asm()
  const H = 6.4
  for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) a.post(0.32, H + 1.6, 0.32, PAL.timberDk, [x, -0.1, z])
  for (const y of [2.2, 4.4]) {
    for (const z of [-1.8, 1.8]) a.bar([-1.8, y, z], [1.8, y, z], 0.18, 0.18, PAL.timber)
    for (const x of [-1.8, 1.8]) a.bar([x, y, -1.8], [x, y, 1.8], 0.18, 0.18, PAL.timber)
  }
  for (const z of [-1.8, 1.8]) {
    a.bar([-1.8, 0.2, z], [1.8, 4.4, z], 0.12, 0.12, PAL.timber)
    a.bar([1.8, 0.2, z], [-1.8, 4.4, z], 0.12, 0.12, PAL.timber)
  }
  a.box(4.4, 0.2, 4.4, PAL.timber, [0, H, 0])
  for (const x of [-2.1, 2.1]) a.box(0.08, 0.9, 4.4, PAL.timberDk, [x, H + 0.55, 0])
  a.box(4.4, 0.08, 0.08, PAL.timberDk, [0, H + 1.0, -2.1])
  // hopper and chute down to the bin on the +x side
  a.cyl(1.7, 0.5, 1.6, PAL.timberLt, [0, H - 1.0, 0], Math.PI / 4, 4)
  a.box(1.0, 0.18, 5.0, PAL.timberLt, [2.6, H - 3.0, 0], [0, Math.PI / 2, 0.55])
  a.box(2.6, 1.6, 2.6, PAL.timber, [4.6, 0.8, 0])
  // ramp that the carts are pushed up
  a.box(1.8, 0.2, 9.0, PAL.timberDk, [0, H / 2 - 0.2, -6.4], [Math.atan2(H, 9.0) * 0.98, 0, 0])
  for (let i = 0; i < 4; i++) a.post(0.22, H * (i / 4) + 0.1, 0.22, PAL.timberDk, [0, -0.1, -10.4 + i * 2.1])
  // spoil heap of waste rock
  a.cone(4.2, 2.6, '#6c5a4e', [5.5, 1.1, 4.8], 0.3, 9, { bare: true })
  for (let i = 0; i < 6; i++) a.rock(0.45 + (i % 3) * 0.15, '#7a685a', [4 + Math.cos(i) * 3.3, 0.25, 4.8 + Math.sin(i) * 3.3], i, 150 + i, 0)
  return { built: a.build(), cols: [box(0, 3.6, 0, 2.2, 3.6, 2.2), box(4.6, 0.8, 0, 1.3, 0.8, 1.3), cyl(5.5, 1.2, 4.8, 3.2, 1.2)] }
}

/** A small timber water tower (~9 m). */
export function waterTower() {
  const a = new Asm()
  for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) a.bar([x * 1.2, 0, z * 1.2], [x * 0.75, 5.3, z * 0.75], 0.3, 0.3, PAL.timberDk)
  for (const y of [1.8, 3.6]) {
    const k = 1.2 - (y / 5.3) * 0.45
    for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) a.bar([x0 * 1.6 * k, y, z0 * 1.6 * k], [x1 * 1.6 * k, y, z1 * 1.6 * k], 0.14, 0.14, PAL.timber)
  }
  a.box(3.4, 0.25, 3.4, PAL.timberDk, [0, 5.4, 0])
  a.cyl(1.85, 1.85, 2.6, PAL.timber, [0, 6.8, 0], 0, 14)
  for (const y of [5.9, 6.8, 7.7]) a.cyl(1.88, 1.88, 0.08, PAL.ironDk, [0, y, 0], 0, 14)
  a.cone(2.1, 1.2, PAL.timberDk, [0, 8.7, 0], 0, 14)
  a.beam([1.85, 6.0, 0], [2.9, 5.0, 0], 0.1, PAL.ironDk, 6)
  return { built: a.build(), cols: [box(0, 2.5, 0, 1.8, 2.5, 1.8)] }
}

// ---------------------------------------------------------------------------------------------------------
// The sculptors' camp

/** A scaffold tower of timber poles, ledgers, braces, plank decks and a ladder (footprint 3 × 3). */
function scaffold(a: Asm, h: number) {
  const poles: [number, number][] = [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]
  for (const [x, z] of poles) a.cyl(0.08, 0.09, h, PAL.timberLt, [x, h / 2 - 0.1, z], 0, 5)
  for (let y = 2; y < h; y += 2) {
    a.bar([-1.5, y, -1.5], [1.5, y, -1.5], 0.08, 0.08, PAL.timber)
    a.bar([-1.5, y, 1.5], [1.5, y, 1.5], 0.08, 0.08, PAL.timber)
    a.bar([-1.5, y, -1.5], [-1.5, y, 1.5], 0.08, 0.08, PAL.timber)
    a.bar([1.5, y, -1.5], [1.5, y, 1.5], 0.08, 0.08, PAL.timber)
    a.bar([-1.5, y - 2, 1.5], [1.5, y, 1.5], 0.06, 0.06, PAL.timberDk)
    a.bar([1.5, y - 2, -1.5], [1.5, y, 1.5], 0.06, 0.06, PAL.timberDk)
  }
  for (const y of [Math.floor(h / 2 / 2) * 2, Math.floor((h - 0.5) / 2) * 2]) {
    for (let k = 0; k < 6; k++) a.box(3.1, 0.07, 0.48, k % 2 ? PAL.timber : PAL.timberLt, [0, y + 0.08, -1.25 + k * 0.5])
  }
  // ladder on the front face
  for (const x of [-0.3, 0.3]) a.bar([x, 0, 1.75], [x, h - 1.5, 1.6], 0.06, 0.06, PAL.timber)
  for (let y = 0.4; y < h - 1.6; y += 0.42) a.bar([-0.3, y, 1.72 - y * 0.01], [0.3, y, 1.72 - y * 0.01], 0.04, 0.04, PAL.timber)
  // pulley arm with a rope and bucket
  a.bar([1.5, h - 0.3, 0], [3.0, h - 0.3, 0], 0.1, 0.1, PAL.timberDk)
  a.beam([2.9, h - 0.4, 0], [2.9, 1.3, 0], 0.012, PAL.rope, 3)
  a.cyl(0.2, 0.16, 0.34, PAL.timberLt, [2.9, 1.15, 0], 0, 8)
}

/** The plaster scale model of the four heads, on a block (local, ~2.6 m wide, facing +z). */
function scaleModel(a: Asm, pos: V3) {
  a.at(pos, 0, () => {
    a.box(2.6, 1.0, 1.1, '#e9e3da', [0, 0.5, 0])
    a.box(2.7, 0.08, 1.2, '#d8d0c4', [0, 0.04, 0])
    for (let i = 0; i < 4; i++) {
      const x = -0.95 + i * 0.63, y = 0.62 + (i === 1 ? 0.06 : 0)
      a.blob([0.2, 0.27, 0.2], '#f1ece4', [x, y, 0.5], 0, 1)
      a.cone(0.05, 0.14, '#ebe5dc', [x, y - 0.02, 0.7], [Math.PI / 2, 0, 0], 4)
      a.box(0.26, 0.05, 0.06, '#dcd4c8', [x, y + 0.1, 0.68])
    }
    // pointing frame: the sculptors' measuring arm over the model
    a.beam([0, 1.0, 0], [0, 1.9, 0], 0.03, PAL.ironDk, 4)
    a.beam([0, 1.85, 0], [0.9, 1.85, 0.5], 0.02, PAL.ironDk, 4)
    a.beam([0.9, 1.85, 0.5], [0.9, 1.15, 0.55], 0.01, PAL.ironDk, 3)
  })
}

export function sculptorsCamp() {
  const a = new Asm()
  const cols: LShape[] = []
  // The ring line passes 11 m behind the camp's middle (its line in this frame: x + z = -15.6), so the shed and the tall
  // scaffold, which stood at the back, stand clear of it (train.md §4.8): the shed at the front left, turned to face
  // the camp, and the tall scaffold where the shed's right end was
  const SHED: [number, number, number] = [-6.5, 6.5, (3 * Math.PI) / 4]
  // workshop shed
  a.at([SHED[0], 0, SHED[1]], SHED[2], () => {
    a.box(7.0, 3.2, 4.4, PAL.timberLt, [0, 1.6, 0])
    for (let i = 0; i < 9; i++) a.box(0.05, 3.1, 0.04, PAL.timber, [-3.2 + i * 0.8, 1.55, 2.21])
    for (const s of [-1, 1]) a.box(7.8, 0.2, 2.9, PAL.timberDk, [0, 3.85, s * 1.2], [s * 0.5, 0, 0])
    a.box(7.8, 0.3, 0.3, PAL.timberDk, [0, 4.5, 0])
    a.box(1.2, 2.2, 0.06, PAL.timberDk, [0.4, 1.1, 2.23])
    for (const x of [-2.4, 2.4]) {
      a.box(1.2, 0.9, 0.05, PAL.lantern, [x, 1.8, 2.24], 0, { glow: true, intensity: 2.4 })
      a.box(1.36, 1.06, 0.04, PAL.timberDk, [x, 1.8, 2.22])
    }
    a.cyl(0.17, 0.17, 2.4, PAL.ironDk, [2.6, 4.6, -0.8], 0, 8)
    a.box(3.0, 0.5, 0.1, PAL.weathered, [0, 3.1, 2.3])
  })
  cols.push(box(SHED[0], 1.6, SHED[1], 3.5, 1.6, 2.2, SHED[2]))
  // two scaffold towers
  a.at([4.2, 0, -6.6], 0.3, () => scaffold(a, 10))
  a.at([7.8, 0, -2.5], -0.25, () => scaffold(a, 8))
  cols.push(box(4.2, 5, -6.6, 1.7, 5, 1.7, 0.3), box(7.8, 4, -2.5, 1.7, 4, 1.7, -0.25))
  // long trestle table with the scale model, facing the mountain (+z)
  a.at([0, 0, 1.5], 0, () => {
    a.box(4.6, 0.12, 1.5, PAL.timberLt, [0, 0.92, 0])
    for (const x of [-2.0, 2.0]) {
      a.bar([x, 0, -0.6], [x, 0.9, 0.6], 0.1, 0.1, PAL.timberDk)
      a.bar([x, 0, 0.6], [x, 0.9, -0.6], 0.1, 0.1, PAL.timberDk)
    }
    scaleModel(a, [0, 0.98, -0.1])
    a.box(0.5, 0.03, 0.35, '#e6dfd0', [1.9, 1.0, 0.45], 0.3)
  })
  cols.push(box(0, 0.7, 1.5, 2.4, 0.7, 0.8))
  // plaster busts on stands
  for (const [x, z] of [[-3.8, 3.0], [3.9, 3.2]]) {
    a.post(0.5, 1.1, 0.5, PAL.timber, [x, 0, z])
    a.blob([0.3, 0.38, 0.3], '#efe9e0', [x, 1.55, z], 0, 1)
    a.box(0.5, 0.25, 0.3, '#e6dfd5', [x, 1.18, z])
  }
  // air compressor with its tank and hoses, jackhammers leaning on a crate
  a.at([4.4, 0, -0.5], -0.4, () => {
    a.box(1.6, 1.0, 1.0, '#7a3a2e', [0, 0.75, 0])
    a.cyl(0.35, 0.35, 1.6, PAL.iron, [0, 1.45, 0], [0, 0, Math.PI / 2], 10)
    for (const x of [-0.6, 0.6]) a.cyl(0.32, 0.32, 0.12, PAL.ironDk, [x, 0.32, 0.55], [Math.PI / 2, 0, 0], 10)
    a.beam([0.8, 0.9, 0], [2.2, 0.08, 1.4], 0.04, PAL.black, 4)
    a.beam([2.2, 0.08, 1.4], [1.0, 0.08, 2.6], 0.04, PAL.black, 4)
  })
  a.at([-4.0, 0, 0], 0.5, () => {
    a.box(1.0, 0.7, 0.7, PAL.timberLt, [0, 0.35, 0])
    for (let i = 0; i < 3; i++) {
      a.at([-0.35 + i * 0.35, 0, 0.42], [-0.22, 0, 0], () => {
        a.cyl(0.07, 0.07, 0.75, PAL.iron, [0, 0.45, 0], 0, 6)
        a.box(0.5, 0.06, 0.06, PAL.ironDk, [0, 0.85, 0])
        a.cyl(0.02, 0.02, 0.3, PAL.ironDk, [0, 0.0, 0], 0, 4)
      })
    }
  })
  // winch, rope coil, wheelbarrow of chips
  a.at([1.5, 0, 4.4], 0.2, () => {
    a.box(1.1, 0.12, 0.7, PAL.timberDk, [0, 0.45, 0])
    a.cyl(0.25, 0.25, 0.9, PAL.timber, [0, 0.75, 0], [0, 0, Math.PI / 2], 8)
    for (const x of [-0.5, 0.5]) a.box(0.1, 0.8, 0.6, PAL.timberDk, [x, 0.45, 0])
  })
  a.at([-1.8, 0, 4.6], -0.6, () => {
    a.cyl(0.32, 0.25, 0.4, PAL.iron, [0, 0.55, 0], [0, 0, 0], 8)
    a.blob([0.28, 0.15, 0.28], '#e5ded2', [0, 0.78, 0], 0, 1)
    a.cyl(0.18, 0.18, 0.06, PAL.ironDk, [0, 0.18, 0.5], [0, 0, Math.PI / 2], 8)
    for (const x of [-0.15, 0.15]) a.bar([x, 0.5, -0.2], [x, 0.6, -1.0], 0.04, 0.04, PAL.timber)
  })
  return { built: a.build(), cols }
}

// ---------------------------------------------------------------------------------------------------------
// Wagons and camps

/** A covered wagon (Conestoga blue bed, red wheels, canvas bonnet), along local z; `broken` tips it over. */
export function wagon(broken = false) {
  const a = new Asm()
  const bedCol = '#5d7189'
  a.push([0, 0, 0], broken ? [-0.07, 0, -0.17] : 0)
  a.box(1.7, 0.75, 3.8, bedCol, [0, 1.3, 0])
  a.box(1.8, 0.1, 3.9, PAL.timberDk, [0, 0.92, 0])
  for (const z of [-1.3, 1.3]) a.box(1.9, 0.14, 0.18, PAL.ironDk, [0, 0.82, z])
  const wheels: [number, number][] = broken ? [[-1, -1.3], [1, -1.3], [-1, 1.3]] : [[-1, -1.3], [1, -1.3], [-1, 1.3], [1, 1.3]]
  for (const [s, z] of wheels) wheel(a, [s * 1.0, 0.78, z], [0, Math.PI / 2, 0], z < 0 ? 0.8 : 0.68, PAL.red)
  // canvas bonnet on hoops
  const nh = broken ? 3 : 5
  for (let i = 0; i < nh; i++) a.torus(0.9, 0.04, Math.PI, PAL.timberLt, [0, 1.68, -1.6 + i * (broken ? 1.1 : 0.8)], 0, [3, 10])
  const canvas = new THREE.CylinderGeometry(0.95, 0.95, broken ? 2.4 : 3.6, 12, 1, true, -Math.PI / 2, Math.PI)
  a.add(canvas, PAL.canvas, { pos: [0, 1.68, broken ? -0.5 : 0], rot: [-Math.PI / 2, 0, 0] })
  a.bar([0, 1.0, 1.9], [0, 0.45, 4.2], 0.12, 0.12, PAL.timberDk)
  a.bar([-0.8, 0.45, 4.2], [0.8, 0.45, 4.2], 0.1, 0.1, PAL.timberDk)
  a.cyl(0.26, 0.24, 0.62, PAL.timber, [1.05, 1.25, -0.4], 0, 8)
  a.pop()
  if (broken) {
    // the broken wheel lying in the snow, and a spill of crates
    wheel(a, [1.9, 0.1, 1.9], [Math.PI / 2, 0, 0.1], 0.68, PAL.red)
    a.box(0.8, 0.55, 0.55, PAL.timberLt, [-1.7, 0.27, 2.2], 0.6)
    a.box(0.7, 0.5, 0.5, PAL.timberLt, [-1.9, 0.25, 1.2], -0.3)
    a.cyl(0.28, 0.26, 0.85, PAL.timber, [-1.5, 0.28, -1.8], [Math.PI / 2, 0.7, 0], 8)
  }
  return { built: a.build(), cols: [box(0, 1.2, 0.2, 1.1, 1.2, 2.3)] }
}

/** A miner's camp: an A-frame tent, a campfire with a coffee pot on a tripod, bedroll, crates, a pick. */
export function minersCamp() {
  const a = new Asm()
  // tent along z, open toward +z
  for (const s of [-1, 1]) a.box(0.06, 2.6, 3.2, PAL.canvas, [s * 0.88, 1.08, 0], [0, 0, s * 0.6])
  a.cyl(0.05, 0.05, 3.4, PAL.timberDk, [0, 2.15, 0], [Math.PI / 2, 0, 0], 5)
  for (const z of [-1.6, 1.6]) a.cyl(0.04, 0.04, 2.2, PAL.timberDk, [0, 1.1, z], 0, 4)
  a.cone(1.3, 2.0, '#2a221e', [0, 1.0, -1.5], [0, Math.PI / 4, 0], 3, { bare: true })
  for (const s of [-1, 1]) for (const z of [-1.4, 1.4]) a.beam([s * 1.5, 1.2, z], [s * 2.6, 0, z * 1.2], 0.012, PAL.rope, 3)
  // campfire
  a.at([0, 0, 3.6], 0, () => {
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * Math.PI * 2
      a.rock([0.22, 0.16, 0.2], i % 2 ? PAL.graniteDk : PAL.granite, [Math.cos(t) * 0.62, 0.08, Math.sin(t) * 0.62], t, 160 + i, 0)
    }
    a.cyl(0.08, 0.08, 1.1, PAL.barkDk, [0, 0.14, 0], [Math.PI / 2, 0.6, 0], 6)
    a.cyl(0.08, 0.08, 1.1, PAL.barkDk, [0, 0.18, 0], [Math.PI / 2, -0.6, 0], 6)
    a.blob([0.35, 0.12, 0.35], '#ff7a2a', [0, 0.12, 0], 0, 1, { glow: true, intensity: 3.2 })
    a.cone(0.2, 0.55, '#ffb347', [0.05, 0.42, 0], 0, 5, { glow: true, intensity: 3.6 })
    a.cone(0.14, 0.4, '#ff8a3a', [-0.12, 0.36, 0.08], 0.5, 5, { glow: true, intensity: 3.4 })
    // tripod and coffee pot
    for (let i = 0; i < 3; i++) {
      const t = (i / 3) * Math.PI * 2 + 0.3
      a.beam([Math.cos(t) * 0.75, 0, Math.sin(t) * 0.75], [0, 1.5, 0], 0.03, PAL.ironDk, 4)
    }
    a.beam([0, 1.5, 0], [0, 0.95, 0], 0.008, PAL.ironDk, 3)
    a.cyl(0.11, 0.15, 0.3, '#3d4a55', [0, 0.78, 0], 0, 8)
    a.cone(0.11, 0.1, '#3d4a55', [0, 0.98, 0], 0, 8)
    a.bar([0.12, 0.8, 0], [0.24, 0.92, 0], 0.03, 0.03, '#3d4a55')
    a.cyl(0.06, 0.06, 1.6, PAL.bark, [1.3, 0.22, 0.5], [Math.PI / 2, 1.1, 0], 6)
  })
  // bedroll, crates, a pick leaning
  a.cyl(0.22, 0.22, 1.5, '#8a2f2a', [1.6, 0.22, 1.6], [0, 0, Math.PI / 2], 8)
  a.box(0.8, 0.55, 0.55, PAL.timberLt, [-1.8, 0.27, 2.2], 0.3)
  a.box(0.6, 0.45, 0.45, PAL.timberLt, [-1.8, 0.77, 2.2], 0.1)
  a.at([-2.3, 0, 1.4], [0, 0.4, -0.35], () => {
    a.cyl(0.035, 0.035, 1.0, PAL.timberLt, [0, 0.5, 0], 0, 5)
    a.bar([-0.32, 1.0, 0], [0.32, 1.0, 0], 0.05, 0.05, PAL.ironDk)
  })
  return { built: a.build(), cols: [box(0, 1.0, 0, 1.4, 1.0, 1.7), box(-1.8, 0.5, 2.2, 0.45, 0.5, 0.35)] }
}

/** A picnic on a flat rock with a view: checked blanket, basket, thermos, mugs (bare parts keep colour). */
export function picnic() {
  const a = new Asm()
  a.rock([3.2, 1.0, 2.6], rockStrata(2), [0, 0.2, 0], 0.3, 170, 1, { bare: true })
  a.box(3.0, 0.4, 2.3, PAL.graniteLt, [0, 0.7, 0], 0.3)
  const red = C('#c43a32'), white = C('#f3ece2')
  const check: ColorFn = (p, _n, out) => out.copy((Math.floor(p.x * 3.3 + 10) + Math.floor(p.z * 3.3 + 10)) % 2 ? red : white)
  a.box(1.8, 0.03, 1.4, check, [0.1, 0.92, 0.1], 0.3, { bare: true })
  a.box(0.55, 0.32, 0.38, '#b48a52', [-0.3, 1.08, -0.1], 0.5, { bare: true })
  a.torus(0.2, 0.02, Math.PI, '#8a6a3e', [-0.3, 1.24, -0.1], 0.5, [3, 8], { bare: true })
  a.cyl(0.07, 0.07, 0.36, '#2f6a58', [0.45, 1.1, -0.25], 0, 8, { bare: true })
  for (const [x, z] of [[0.55, 0.25], [0.25, 0.45]]) a.cyl(0.05, 0.045, 0.1, PAL.white, [x, 0.98, z], 0, 8, { bare: true })
  a.cyl(0.16, 0.16, 0.02, PAL.white, [-0.15, 0.95, 0.4], 0, 10, { bare: true })
  return { built: a.build(), cols: [cyl(0, 0.6, 0, 2.6, 0.6)] }
}

/** "DANGER: BLASTING": a warning board on posts, a plunger detonator and a reel of firing wire. */
export function blastSite() {
  const a = new Asm()
  for (const x of [-1.15, 1.15]) a.post(0.14, 2.3, 0.14, PAL.timberDk, [x, -0.1, 0])
  a.box(2.6, 1.1, 0.08, PAL.white, [0, 1.65, 0.06])
  a.box(2.7, 0.12, 0.1, PAL.red, [0, 2.22, 0.06])
  a.box(2.7, 0.12, 0.1, PAL.red, [0, 1.08, 0.06])
  // plunger box
  a.at([1.6, 0, 1.8], -0.4, () => {
    a.box(0.4, 0.34, 0.34, '#6a3424', [0, 0.17, 0])
    a.cyl(0.025, 0.025, 0.45, PAL.ironDk, [0, 0.55, 0], 0, 5)
    a.box(0.42, 0.05, 0.05, PAL.ironDk, [0, 0.78, 0])
  })
  // wire reel on its stand
  a.at([-1.4, 0, 1.6], 0.5, () => {
    for (const z of [-0.2, 0.2]) a.cyl(0.38, 0.38, 0.05, PAL.timber, [0, 0.55, z], [Math.PI / 2, 0, 0], 12)
    a.cyl(0.2, 0.2, 0.4, '#b0412e', [0, 0.55, 0], [Math.PI / 2, 0, 0], 10)
    for (const x of [-0.3, 0.3]) a.bar([x, 0, 0], [0, 0.55, 0], 0.05, 0.05, PAL.timberDk)
  })
  a.beam([1.6, 0.1, 1.8], [-1.4, 0.05, 1.6], 0.012, PAL.black, 3)
  a.beam([-1.4, 0.05, 1.6], [-6, 0.05, 5], 0.012, PAL.black, 3)
  return { built: a.build(), cols: [box(0, 1.2, 0, 1.3, 1.2, 0.15)] }
}

/** A half-dug test pit: dark hole with a dirt rim, a spoil mound, a pick and a shovel stuck in, a bucket. */
export function testPit() {
  const a = new Asm()
  a.cyl(1.3, 1.3, 0.04, '#3a2a1e', [0, 0.05, 0], 0, 14, { bare: true })
  a.torus(1.35, 0.22, Math.PI * 2, PAL.dirt, [0, 0.08, 0], [Math.PI / 2, 0, 0], [5, 16], { bare: true })
  a.cone(1.6, 0.9, PAL.dirt, [2.6, 0.35, 0.4], 0, 9, { bare: true })
  a.at([2.4, 0.5, 0.2], [0, 0, 0.45], () => {
    a.cyl(0.035, 0.035, 1.1, PAL.timberLt, [0, 0.45, 0], 0, 5)
    a.bar([-0.34, 0.98, 0], [0.34, 0.95, 0], 0.05, 0.05, PAL.ironDk)
  })
  a.at([2.9, 0.4, 0.8], [0.2, 0, -0.3], () => {
    a.cyl(0.03, 0.03, 1.2, PAL.timberLt, [0, 0.6, 0], 0, 5)
    a.box(0.3, 0.38, 0.04, PAL.iron, [0, -0.1, 0])
  })
  a.cyl(0.18, 0.15, 0.32, PAL.timberLt, [-1.7, 0.16, 0.6], 0, 8)
  a.cyl(0.03, 0.03, 1.4, PAL.timberLt, [-1.2, 0.7, -1.4], 0, 4)
  a.box(0.4, 0.26, 0.02, PAL.red, [-1.0, 1.25, -1.4], 0, { bare: true })
  return { built: a.build(), cols: [] as LShape[] }
}

/** Atop the View Butte: a flagpole, a bench and a coin telescope aimed at the faces (+z), and a cairn. */
export function viewSummit() {
  const a = new Asm()
  a.cyl(0.07, 0.1, 9, '#d9d6d0', [-2.5, 4.4, -1.0], 0, 8)
  a.blob(0.14, PAL.brass, [-2.5, 9.0, -1.0], 0, 1)
  for (let i = 0; i < 6; i++) a.box(1.6, 0.18, 0.02, i % 2 ? PAL.white : PAL.red, [-1.7, 8.55 - i * 0.18, -1.0])
  a.box(0.7, 0.54, 0.025, '#2f4a7a', [-2.1, 8.55 - 0.27 + 0.09, -0.99])
  // bench
  a.box(1.9, 0.08, 0.5, PAL.timber, [1.2, 0.5, 0.6])
  a.box(1.9, 0.4, 0.06, PAL.timber, [1.2, 0.85, 0.35], [-0.12, 0, 0])
  for (const x of [0.4, 2.0]) a.box(0.08, 0.5, 0.5, PAL.timberDk, [x, 0.25, 0.6])
  // coin telescope on a post, looking at the faces
  a.cyl(0.08, 0.12, 1.15, PAL.ironDk, [3.4, 0.57, 1.2], 0, 8)
  a.at([3.4, 1.25, 1.2], [-0.12, 0, 0], () => {
    a.cyl(0.13, 0.11, 0.6, '#3c6e5a', [0, 0, 0], [Math.PI / 2, 0, 0], 10)
    a.cyl(0.15, 0.15, 0.08, PAL.ironDk, [0, 0, 0.33], [Math.PI / 2, 0, 0], 10)
    a.box(0.24, 0.24, 0.2, '#3c6e5a', [0, -0.05, -0.2])
  })
  return { built: a.build(), cols: [cyl(-2.5, 4.5, -1.0, 0.25, 4.5), box(1.2, 0.5, 0.6, 1.0, 0.5, 0.3), cyl(3.4, 0.6, 1.2, 0.3, 0.6)] }
}

/** A fire lookout tower on the ridge (backdrop: no colliders), ~17 m. */
export function lookoutTower() {
  const a = new Asm()
  const H = 13
  const foot = 3.0, top = 1.7
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  for (const [x, z] of corners) a.bar([x * foot, -0.5, z * foot], [x * top, H, z * top], 0.3, 0.3, PAL.timberDk)
  for (let lv = 0; lv < 3; lv++) {
    const y0 = (lv / 3) * H, y1 = ((lv + 1) / 3) * H
    const k0 = foot + (top - foot) * (y0 / H), k1 = foot + (top - foot) * (y1 / H)
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4]
      a.bar([ax * k1, y1, az * k1], [bx * k1, y1, bz * k1], 0.16, 0.16, PAL.timber)
      a.bar([ax * k0, y0, az * k0], [bx * k1, y1, bz * k1], 0.1, 0.1, PAL.timber)
      a.bar([bx * k0, y0, bz * k0], [ax * k1, y1, az * k1], 0.1, 0.1, PAL.timber)
    }
  }
  a.box(4.6, 0.25, 4.6, PAL.timberDk, [0, H + 0.1, 0])
  a.box(3.4, 2.6, 3.4, PAL.timberLt, [0, H + 1.5, 0])
  for (const [x, z, ry] of [[0, 1.72, 0], [0, -1.72, 0], [1.72, 0, Math.PI / 2], [-1.72, 0, Math.PI / 2]] as [number, number, number][]) a.box(2.8, 1.1, 0.05, '#ffd9a0', [x, H + 1.9, z], ry, { glow: true, intensity: 1.7 })
  a.cyl(0.2, 3.4, 1.6, '#6a3a2a', [0, H + 3.6, 0], Math.PI / 4, 4)
  for (const [x, z] of corners) a.post(0.08, 1.0, 0.08, PAL.timberDk, [x * 2.2, H + 0.2, z * 2.2])
  return { built: a.build() }
}

/** An eagle's nest of sticks with the eagle sitting in it (on top of the tallest needle). */
export function eagleNest() {
  const a = new Asm()
  a.torus(0.85, 0.32, Math.PI * 2, '#6b5034', [0, 0.25, 0], [Math.PI / 2, 0, 0], [5, 12])
  a.cyl(0.8, 0.6, 0.3, '#5a4230', [0, 0.12, 0], 0, 10)
  const r = rand(5)
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2 + r()
    a.beam([Math.cos(t) * 0.5, 0.2, Math.sin(t) * 0.5], [Math.cos(t + 0.4) * 1.4, 0.3 + r() * 0.3, Math.sin(t + 0.4) * 1.4], 0.035, '#7a5c3c', 3)
  }
  a.blob([0.32, 0.36, 0.5], '#4a3426', [0, 0.65, 0], 0, 1, { bare: true })
  a.blob(0.2, PAL.white, [0, 1.05, 0.25], 0, 1, { bare: true })
  a.cone(0.07, 0.2, '#e2b23a', [0, 1.02, 0.5], [Math.PI / 2, 0, 0], 5, { bare: true })
  return { built: a.build() }
}

/** A cluster of frost crystals (toward the Frost Kingdom), pale ice with a faint glow at the core. */
export function iceShards(seed: number) {
  const a = new Asm()
  const r = rand(seed)
  for (let i = 0; i < 6; i++) {
    const t = r() * Math.PI * 2, d = i === 0 ? 0 : 0.5 + r() * 0.7
    const h = 1.0 + r() * 1.6
    const tilt = d * 0.4
    a.cone(0.18 + r() * 0.12, h, i % 2 ? '#cdeefa' : '#a9dcf2', [Math.cos(t) * d, h / 2 - 0.1, Math.sin(t) * d], [Math.sin(t) * tilt, 0, -Math.cos(t) * tilt], 5)
  }
  a.cone(0.12, 1.2, '#bdf0ff', [0, 0.55, 0], 0, 5, { glow: true, intensity: 1.6 })
  return a.build()
}
