/**
 * One-off builds for the mill sector. Each adds its parts to an assembler in its own local frame (origin on the
 * ground at its centre, +Z = its front) and returns its colliders in that frame, so the sector can merge a group
 * of landmarks into a mesh or two and place their colliders in the world.
 */
import * as THREE from 'three'
import { Asm, type ColorFn, type V3 } from './asm'
import { PAL } from './props'

const PI = Math.PI

/** A collider in a landmark's local frame: box (centre + half extents, optional yaw) or vertical cylinder. */
export type LShape = { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number; rx?: number } | { kind: 'cyl'; x: number; y: number; z: number; r: number; hh: number }
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry = 0): LShape => ({ kind: 'box', x, y, z, hx, hy, hz, ry })
const cyl = (x: number, y: number, z: number, r: number, hh: number): LShape => ({ kind: 'cyl', x, y, z, r, hh })

/** Vertical boards: a colour with darker seams every `w` metres along the face. */
const boards = (base: string, w: number, axis: 'x' | 'z'): ColorFn => {
  const c = new THREE.Color(base)
  return (p, _n, out) => {
    const t = (axis === 'x' ? p.x : p.z) / w
    const f = t - Math.floor(t)
    out.copy(c).multiplyScalar(f < 0.12 ? 0.72 : 0.94 + 0.08 * Math.sin(Math.floor(t) * 12.9898))
  }
}
/** Rough coursed stone. */
const masonry = (base: string): ColorFn => {
  const c = new THREE.Color(base)
  return (p, _n, out) => {
    const row = Math.floor(p.y / 0.42)
    const col = Math.floor((p.x + p.z + (row % 2) * 0.35) / 0.7)
    const v = Math.sin(row * 12.9898 + col * 78.233) * 43758.5453
    out.copy(c).multiplyScalar(0.84 + 0.2 * (v - Math.floor(v)))
  }
}

/** A gable roof over a w (x) × d (z) footprint, ridge along X, eaves at y; boards underneath, snow settles on top. */
function gableRoof(a: Asm, w: number, d: number, y: number, pitch: number, over: number, color: string, thick = 0.25) {
  const half = d / 2 + over
  const rise = (d / 2) * Math.tan(pitch)
  const slope = half / Math.cos(pitch)
  for (const s of [1, -1]) a.cbox(w + over * 2, thick, slope + 0.1, color, { pos: [0, y + rise / 2 - (over * Math.tan(pitch)) / 2 + 0.1, (s * half) / 2], rot: [s * pitch, 0, 0] })
  return y + rise
}
/** Gable-end triangles (wall infill) for a roof of pitch over depth d at eaves height y. */
function gableEnds(a: Asm, w: number, d: number, y: number, pitch: number, color: string | ColorFn) {
  const sh = new THREE.Shape()
  sh.moveTo(-d / 2, 0)
  sh.lineTo(d / 2, 0)
  sh.lineTo(0, (d / 2) * Math.tan(pitch))
  sh.closePath()
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false })
  for (const x of [w / 2 - 0.1, -w / 2 - 0.1]) a.add(g, color, { pos: [x, y, 0], rot: [0, PI / 2, 0] })
}
/** A glowing window with a frame and sill on a wall facing +Z (local), centred at pos. */
function windowZ(a: Asm, pos: V3, w: number, h: number, frame = '#f1ece2') {
  a.cbox(w, h, 0.06, '#ffcf8a', { pos, glow: true, intensity: 2.0 })
  a.cbox(w + 0.16, 0.1, 0.12, frame, { pos: [pos[0], pos[1] + h / 2, pos[2] + 0.02] })
  a.cbox(w + 0.24, 0.1, 0.22, frame, { pos: [pos[0], pos[1] - h / 2 - 0.04, pos[2] + 0.06] })
  a.cbox(0.07, h, 0.1, frame, { pos: [pos[0], pos[1], pos[2] + 0.03] })
  a.cbox(w, 0.06, 0.1, frame, { pos: [pos[0], pos[1], pos[2] + 0.03] })
  for (const s of [-1, 1]) a.cbox(0.07, h + 0.1, 0.1, frame, { pos: [pos[0] + s * (w / 2 + 0.04), pos[1], pos[2] + 0.02] })
}

// ---------------------------------------------------------------------------------------------------------
// The farmstead

/** The big red barn: gable end at +Z with its great doors flung open on hay, a hayloft door and a cupola. */
export function barn(a: Asm): LShape[] {
  const W = 12, D = 18, E = 5.6, P = 0.72
  const red = boards(PAL.red, 0.42, 'x')
  const redZ = boards(PAL.red, 0.42, 'z')
  a.box(W + 0.4, 0.6, D + 0.4, masonry('#8f8a82'), { pos: [0, -0.3, 0] })
  // side and back walls
  for (const s of [-1, 1]) a.box(0.25, E - 0.3, D, redZ, { pos: [s * (W / 2 - 0.12), 0.3, 0] })
  a.box(W, E - 0.3, 0.25, red, { pos: [0, 0.3, -D / 2 + 0.12] })
  // front wall around the doorway (4.8 wide × 4.4 tall)
  const dw = 4.8, dh = 4.4
  for (const s of [-1, 1]) a.box((W - dw) / 2, E - 0.3, 0.25, red, { pos: [s * (dw / 2 + (W - dw) / 4), 0.3, D / 2 - 0.12] })
  a.box(dw, E - 0.3 - dh, 0.25, red, { pos: [0, 0.3 + dh, D / 2 - 0.12] })
  a.push([0, 0, 0], PI / 2)
  gableEnds(a, D, W, E, P, red)
  a.pop()
  // white trim: corners, eaves, door frame, X braces on the open doors
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a.box(0.3, E, 0.3, '#f2eee6', { pos: [sx * (W / 2), 0, sz * (D / 2)] })
  a.box(dw + 0.5, 0.3, 0.32, '#f2eee6', { pos: [0, dh + 0.3, D / 2] })
  for (const s of [-1, 1]) {
    a.box(0.3, dh + 0.3, 0.32, '#f2eee6', { pos: [s * (dw / 2 + 0.1), 0, D / 2] })
    // the open door leaf
    a.at([s * (dw / 2 + 0.1), 0.3, D / 2 + 0.1], s * -1.25, () => {
      a.box(dw / 2, dh - 0.1, 0.15, red, { pos: [s * (dw / 4), 0, 0] })
      a.beam([s * 0.1, 0.1, 0.1], [s * (dw / 2 - 0.1), dh - 0.2, 0.1], 0.14, '#f2eee6')
      a.beam([s * (dw / 2 - 0.1), 0.1, 0.1], [s * 0.1, dh - 0.2, 0.1], 0.14, '#f2eee6')
    })
  }
  // the hayloft door with hay spilling out, its hood and hoist beam
  a.box(2.0, 1.8, 0.1, '#3a2620', { pos: [0, E + 0.4, D / 2 + 0.05] })
  a.box(2.3, 0.18, 0.2, '#f2eee6', { pos: [0, E + 2.2, D / 2 + 0.08] })
  a.blob(1.8, 0.7, 0.9, PAL.straw, { pos: [0, E + 0.6, D / 2 + 0.2], detail: 1, rough: 0.15, bare: true })
  a.cbox(0.22, 0.22, 2.2, PAL.woodDark, { pos: [0, E + 3.4, D / 2 + 0.6] })
  a.cyl(0.02, 0.02, 2.4, 3, '#b39a6a', { pos: [0, E + 0.9, D / 2 + 1.6] })
  // interior: dark floor and walls, stacked bales and loose hay (no snow in here)
  a.box(W - 0.5, 0.05, D - 0.5, '#4a3a2c', { pos: [0, 0.3, 0], bare: true })
  a.box(W - 0.6, E - 0.4, 0.05, '#3a2a22', { pos: [0, 0.35, -D / 2 + 0.3], bare: true })
  for (const s of [-1, 1]) a.box(0.05, E - 0.4, D - 0.6, '#3a2a22', { pos: [s * (W / 2 - 0.3), 0.35, 0], bare: true })
  a.box(W - 0.6, 0.05, D - 0.6, '#2e221c', { pos: [0, E - 0.1, 0], bare: true })
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3 - (i > 1 ? 1 : 0); j++) a.box(1.6, 0.85, 1.0, PAL.straw, { pos: [-3.4 + j * 1.7 + (i % 2) * 0.5, 0.33 + i * 0.86, -D / 2 + 2.2], jitter: 0.08, bare: true })
  a.blob(4.0, 1.1, 3.0, '#d2aa60', { pos: [1.5, 0.5, 2.5], detail: 1, rough: 0.15, bare: true })
  a.blob(2.2, 0.6, 1.8, '#c9a058', { pos: [-2.2, 0.4, 5.2], detail: 0, rough: 0.12, bare: true })
  // roof (dark shingles underneath, snow on top) and a cupola with a rooster vane
  // gableRoof's ridge runs along X; the barn's ridge runs along Z, so build it turned
  a.push([0, 0, 0], PI / 2)
  const ridge = gableRoof(a, D, W, E, P, 0.6, '#5a4038')
  a.pop()
  a.box(1.6, 1.3, 1.6, '#f2eee6', { pos: [0, ridge - 0.2, -2] })
  for (const s of [-1, 1]) a.box(1.62, 0.8, 0.1, '#3a2620', { pos: [0, ridge + 0.05, -2 + s * 0.78] })
  a.cone(1.3, 1.1, 4, '#5a4038', { pos: [0, ridge + 1.1, -2], rot: PI / 4 })
  a.cyl(0.03, 0.03, 1.2, 3, PAL.iron, { pos: [0, ridge + 2.1, -2] })
  a.cbox(0.5, 0.35, 0.05, PAL.iron, { pos: [0.05, ridge + 3.0, -2] })
  return [box(0, E / 2, 0, W / 2 + 0.1, E / 2, D / 2 - 1.5), box(-(dw / 2 + (W - dw) / 4), E / 2, D / 2 - 0.4, (W - dw) / 4 + 0.1, E / 2, 0.4), box(dw / 2 + (W - dw) / 4, E / 2, D / 2 - 0.4, (W - dw) / 4 + 0.1, E / 2, 0.4)]
}

/** A tall stave silo with iron hoops, a domed cap, a ladder and a chute. */
export function silo(a: Asm): LShape[] {
  const R = 2.6, H = 12.5
  const staves: ColorFn = (p, _n, out) => {
    const ang = Math.atan2(p.z, p.x)
    const hoop = (p.y % 1.6) < 0.12
    out.set(hoop ? '#5c5a58' : Math.floor(ang * 9) % 2 ? '#cfc4b0' : '#c4b8a2')
  }
  a.cyl(R + 0.25, R + 0.3, 0.7, 16, masonry('#8f8a82'), { pos: [0, -0.2, 0] })
  a.cyl(R, R, H, 16, staves, { pos: [0, 0.5, 0] })
  a.add(new THREE.SphereGeometry(R + 0.12, 16, 6, 0, PI * 2, 0, PI / 2), '#7f8a8e', { pos: [0, H + 0.45, 0] })
  a.cyl(0.4, 0.5, 0.6, 8, '#6f7a7e', { pos: [0, H + R + 0.2, 0] })
  for (let i = 0; i < 26; i++) a.cbox(0.6, 0.06, 0.06, PAL.iron, { pos: [0, 0.8 + i * 0.47, R + 0.18] })
  for (const s of [-1, 1]) a.cbox(0.06, H, 0.06, PAL.iron, { pos: [s * 0.3, 0.5 + H / 2, R + 0.18] })
  a.box(1.0, H - 1, 0.5, '#a39a8a', { pos: [R * 0.7, 0.5, -R * 0.7], rot: PI / 4 })
  return [cyl(0, H / 2, 0, R + 0.2, H / 2 + 0.5)]
}

/** The farmhouse: two storeys of whitewashed stone, slate roof, glowing windows, porch and twin chimneys. */
export function farmhouse(a: Asm): { cols: LShape[]; chimney: V3 } {
  const W = 11, D = 8, E = 5.8, P = 0.78
  const wall = masonry('#ece5d6')
  a.box(W + 0.3, 0.5, D + 0.3, masonry('#8f8a82'), { pos: [0, -0.2, 0] })
  a.box(W, E, D, wall, { pos: [0, 0.3, 0] })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 7; k++) a.box(0.45, 0.4, 0.45, '#cfc5b2', { pos: [sx * (W / 2 - 0.1), 0.3 + k * 0.82, sz * (D / 2 - 0.1)] })
  gableEnds(a, W, D, E + 0.3, P, wall)
  const ridge = gableRoof(a, W, D, E + 0.3, P, 0.55, '#4f4a52', 0.3)
  // windows: front, back, ends
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    if (Math.abs(x) > 1) windowZ(a, [x, 1.9, D / 2 + 0.04], 1.0, 1.25)
    windowZ(a, [x, 4.4, D / 2 + 0.04], 1.0, 1.15)
    a.push([0, 0, 0], PI)
    windowZ(a, [x, 4.4, D / 2 + 0.04], 0.9, 1.1)
    a.pop()
  }
  for (const s of [-1, 1]) {
    // green shutters beside the upstairs front windows
    for (const x of [-3.6, 3.6]) a.cbox(0.4, 1.2, 0.06, '#3d5a40', { pos: [x + s * 0.75, 4.4, D / 2 + 0.06] })
    a.push([0, 0, 0], (s * PI) / 2)
    windowZ(a, [0, 4.4, W / 2 + 0.04], 0.9, 1.0)
    a.pop()
  }
  // the front door, porch and lantern
  a.cbox(1.2, 2.2, 0.1, '#3d5a40', { pos: [0, 1.4, D / 2 + 0.05] })
  a.cbox(0.25, 0.25, 0.05, '#ffcf8a', { pos: [0, 2.3, D / 2 + 0.12], glow: true })
  a.cbox(2.6, 0.18, 1.6, '#4f4a52', { pos: [0, 2.85, D / 2 + 0.75], rot: [0.25, 0, 0] })
  for (const s of [-1, 1]) a.cyl(0.08, 0.08, 2.7, 6, '#f1ece2', { pos: [s * 1.1, 0.3, D / 2 + 1.4] })
  a.box(2.4, 0.3, 1.6, '#9a958c', { pos: [0, 0.0, D / 2 + 0.85] })
  a.cbox(0.2, 0.28, 0.2, '#ffc070', { pos: [1.0, 2.2, D / 2 + 0.3], glow: true, intensity: 2.6 })
  // chimneys at both gable ends
  for (const s of [-1, 1]) {
    a.box(1.0, ridge - E + 1.6, 0.9, masonry('#b9ae9c'), { pos: [s * (W / 2 - 0.3), E, 0] })
    a.box(1.15, 0.2, 1.05, '#8f8a82', { pos: [s * (W / 2 - 0.3), ridge + 1.6, 0] })
    for (const z of [-0.2, 0.2]) a.cyl(0.13, 0.13, 0.4, 6, '#a0654a', { pos: [s * (W / 2 - 0.3), ridge + 1.8, z] })
  }
  // window boxes under the downstairs windows
  for (const x of [-3.6, 3.6]) a.box(1.2, 0.25, 0.3, PAL.woodDark, { pos: [x, 1.1, D / 2 + 0.2] })
  return { cols: [box(0, E / 2, 0, W / 2 + 0.2, E / 2 + 0.3, D / 2 + 0.2)], chimney: [-(W / 2 - 0.3), ridge + 2.0, 0] }
}

/** A chicken coop on stilts with a ramp, nest boxes and a little fenced run. */
export function coop(a: Asm): LShape[] {
  for (const x of [-1.1, 1.1]) for (const z of [-0.8, 0.8]) a.box(0.14, 0.7, 0.14, PAL.woodDark, { pos: [x, 0, z] })
  a.box(2.6, 1.5, 2.0, boards('#b98a54', 0.3, 'x'), { pos: [0, 0.7, 0] })
  a.box(0.6, 0.7, 0.5, '#2a1d16', { pos: [0, 0.9, 1.0] })
  a.box(1.0, 0.7, 0.8, boards('#a8794a', 0.25, 'x'), { pos: [1.7, 0.85, 0] })
  a.cbox(3.2, 0.12, 2.8, PAL.red, { pos: [0, 2.45, 0], rot: [0.22, 0, 0] })
  a.beam([0, 0.75, 1.2], [0, 0.0, 2.6], [0.5, 0.06], PAL.wood)
  // the run: posts and rails
  for (let i = 0; i < 7; i++) {
    const ang = (i / 6) * PI
    a.box(0.08, 1.0, 0.08, PAL.woodDark, { pos: [Math.cos(ang) * 3.2, 0, 1.0 + Math.sin(ang) * 2.6] })
  }
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * PI, a1 = ((i + 1) / 6) * PI
    for (const y of [0.35, 0.9]) a.beam([Math.cos(a0) * 3.2, y, 1.0 + Math.sin(a0) * 2.6], [Math.cos(a1) * 3.2, y, 1.0 + Math.sin(a1) * 2.6], 0.05, '#c9c4b8')
  }
  return [box(0.3, 1.2, 0, 1.6, 1.2, 1.1)]
}

/** A stone well with a little shingled roof, winch and bucket. */
export function well(a: Asm): LShape[] {
  a.add(new THREE.CylinderGeometry(1.0, 1.05, 0.9, 12, 1, true), masonry('#9a958c'), { pos: [0, 0.45, 0] })
  a.add(new THREE.TorusGeometry(1.0, 0.16, 5, 14), '#8f8a82', { pos: [0, 0.92, 0], rot: [PI / 2, 0, 0] })
  a.cyl(0.92, 0.92, 0.05, 12, '#1d2328', { pos: [0, 0.5, 0], bare: true })
  for (const s of [-1, 1]) a.box(0.16, 2.4, 0.16, PAL.woodDark, { pos: [s * 0.95, 0.5, 0] })
  a.cbox(2.1, 0.12, 0.12, PAL.wood, { pos: [0, 1.75, 0] })
  a.cyl(0.18, 0.18, 0.3, 8, '#7a7a76', { pos: [0, 1.0, 0] })
  a.cyl(0.01, 0.01, 0.65, 3, '#b39a6a', { pos: [0, 1.1, 0] })
  for (const s of [1, -1]) a.cbox(2.4, 0.1, 1.2, PAL.red, { pos: [0, 3.05, s * 0.45], rot: [s * 0.6, 0, 0] })
  // T Mill 10: inside the rim and up past the windlass to 2.6 m (a running jump lands on 2.4 m), under the roof, so
  // nobody stands on the drum over the shaft
  return [cyl(0, 1.3, 0, 1.1, 1.3)]
}

/** A little old tractor: big rear wheels, red bonnet, a snowy seat. */
export function tractor(a: Asm): LShape[] {
  const tyre = '#2a2a2c'
  for (const s of [-1, 1]) {
    a.add(new THREE.CylinderGeometry(0.75, 0.75, 0.42, 14), tyre, { pos: [-0.7, 0.75, s * 0.85], rot: [PI / 2, 0, 0] })
    a.add(new THREE.CylinderGeometry(0.42, 0.42, 0.44, 10), '#c33a2c', { pos: [-0.7, 0.75, s * 0.86], rot: [PI / 2, 0, 0] })
    a.add(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12), tyre, { pos: [1.3, 0.42, s * 0.6], rot: [PI / 2, 0, 0] })
    a.cbox(0.9, 0.08, 0.5, '#c33a2c', { pos: [-0.7, 1.55, s * 0.85] })
  }
  a.box(1.9, 0.8, 0.8, '#c33a2c', { pos: [0.5, 0.75, 0] })
  a.box(0.2, 0.7, 0.75, '#3a3a3c', { pos: [1.45, 0.75, 0] })
  a.cyl(0.06, 0.06, 0.9, 6, '#3a3a3c', { pos: [0.9, 1.5, 0.2] })
  a.box(0.5, 0.15, 0.55, '#2e2e30', { pos: [-0.6, 1.3, 0] })
  a.cbox(0.06, 0.6, 0.06, '#2e2e30', { pos: [-0.1, 1.75, 0], rot: [0, 0, 0.5] })
  a.add(new THREE.TorusGeometry(0.2, 0.03, 4, 10), '#2e2e30', { pos: [0.05, 2.05, 0], rot: [PI / 2, 0, 0.5] })
  return [box(0.2, 0.8, 0, 1.4, 0.8, 1.1)]
}

// ---------------------------------------------------------------------------------------------------------
// The windmill

/** The windmill tower on its knoll: whitewashed tapering tower, stage, door, little windows, wooden cap. */
export function windmillTower(a: Asm): { cols: LShape[]; hub: V3 } {
  const H = 15.5, R0 = 4.1, R1 = 2.8
  const render: ColorFn = (p, _n, out) => {
    out.set('#ece6d8')
    if (p.y < 1.2) out.multiplyScalar(0.84)
  }
  a.cyl(R0 + 0.6, R0 + 0.8, 1.0, 14, masonry('#8f8a82'), { pos: [0, -0.4, 0] })
  a.cyl(R1, R0, H, 14, render, { pos: [0, 0.5, 0] })
  // the stage (gallery) at 5 m with its rail
  a.cyl(R0 + 1.4, R0 + 1.4, 0.18, 16, PAL.woodDark, { pos: [0, 5.2, 0] })
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * PI * 2
    a.box(0.08, 1.0, 0.08, PAL.woodDark, { pos: [Math.cos(ang) * (R0 + 1.3), 5.35, Math.sin(ang) * (R0 + 1.3)] })
    a.beam([Math.cos(ang) * (R0 + 1.3), 6.3, Math.sin(ang) * (R0 + 1.3)], [Math.cos(ang + PI / 8) * (R0 + 1.3), 6.3, Math.sin(ang + PI / 8) * (R0 + 1.3)], 0.07, PAL.wood)
    if (i % 4 === 0) a.beam([Math.cos(ang) * (R0 + 1.3), 5.2, Math.sin(ang) * (R0 + 1.3)], [Math.cos(ang) * (R0 - 0.2), 3.6, Math.sin(ang) * (R0 - 0.2)], 0.1, PAL.woodDark)
  }
  // door and windows (some lit)
  a.cbox(1.3, 2.3, 0.2, '#5a4030', { pos: [0, 1.65, R0 - 0.02] })
  a.cbox(1.6, 0.25, 0.3, '#f1ece2', { pos: [0, 2.9, R0 - 0.02] })
  const wins: [number, number, boolean][] = [[0.6, 7.6, true], [2.5, 10.4, false], [-2.2, 12.6, true], [3.4, 4.0, true], [-3.0, 8.8, false]]
  for (const [ang, y, lit] of wins) {
    const rr = R0 + ((R1 - R0) * (y - 0.5)) / H
    a.at([Math.sin(ang) * rr, y, Math.cos(ang) * rr], ang, () => {
      a.cbox(0.7, 0.9, 0.12, lit ? '#ffcf8a' : '#3a3440', { glow: lit, intensity: 1.9 })
      a.cbox(0.9, 0.12, 0.25, '#f1ece2', { pos: [0, -0.5, 0.05] })
    })
  }
  // the cap: a boat-shaped dome of weathered boards, with the windshaft out the front and a fantail behind
  a.cyl(R1 + 0.35, R1 + 0.35, 0.4, 14, PAL.woodDark, { pos: [0, H + 0.4, 0] })
  a.add(new THREE.SphereGeometry(1, 12, 7, 0, PI * 2, 0, PI / 2), boards('#7a4a34', 0.35, 'x'), { pos: [0, H + 0.75, 0], scale: [R1 + 0.4, 3.0, R1 + 1.4] })
  a.ccyl(0.32, 2.4, 8, PAL.woodDark, { pos: [0, H + 1.6, R1 + 0.9], rot: [PI / 2 - 0.12, 0, 0] })
  // fantail
  a.beam([0, H + 0.8, -R1 - 0.6], [0, H + 3.6, -R1 - 3.0], 0.18, PAL.woodDark)
  a.beam([0, H + 0.8, -R1 - 0.6], [0, H + 2.0, -R1 - 3.2], 0.14, PAL.woodDark)
  for (let i = 0; i < 6; i++) a.at([0, H + 3.4, -R1 - 3.0], [i * (PI / 3), PI / 2, 0], () => a.cbox(0.05, 1.2, 0.35, i % 2 ? '#e8e0cc' : '#a33b2f', { pos: [0, 0.6, 0] }))
  a.cyl(0.05, 0.05, 1.3, 3, PAL.iron, { pos: [0, H + 3.5, 0] })
  return { cols: [cyl(0, H / 2, 0, R0 + 0.3, H / 2 + 0.5)], hub: [0, H + 1.6 + Math.sin(0.12) * 1.2, R1 + 2.05] }
}

/** Four lattice sails around the hub (origin), in the local XY plane; turn them about local Z. */
export function windmillSails(seed: number, L = 10.5) {
  const a = new Asm(seed)
  a.ccyl(0.45, 0.6, 10, PAL.woodDark, { rot: [PI / 2, 0, 0] })
  for (let k = 0; k < 4; k++) {
    a.push([0, 0, 0.25], [0, 0, (k * PI) / 2 + 0.2])
    a.cbox(0.28, L + 0.6, 0.22, '#5e4430', { pos: [0, (L + 0.6) / 2, 0] }) // stock
    const w0 = 1.9
    for (const s of [-1, 1]) a.cbox(0.09, L - 1.6, 0.1, '#8a6440', { pos: [s * w0 * (s < 0 ? 0.35 : 1), 1.6 + (L - 1.6) / 2, 0.06] })
    for (let i = 0; i <= 12; i++) a.cbox(w0 * 1.35 + 0.1, 0.07, 0.07, '#8a6440', { pos: [w0 * 0.33, 1.6 + (i * (L - 1.6)) / 12, 0.06] })
    // two sails carry canvas, two are bare lattice
    if (k % 2 === 0) a.cbox(w0 * 1.3, (L - 2.4) * 0.92, 0.03, '#efe6d0', { pos: [w0 * 0.33, 1.6 + (L - 1.6) / 2 + 0.2, 0.12], bare: true })
    a.pop()
  }
  return a.prop()
}

// ---------------------------------------------------------------------------------------------------------
// Bridges

/**
 * The red covered bridge, along local X (`len` m), deck at local y = 0; stone abutments drop `drop` m to the
 * banks. Portals at both ends, small windows, a snowy gable roof.
 */
export function coveredBridge(a: Asm, len: number, drop: number): LShape[] {
  const Wd = 5.2, Hw = 3.4, P = 0.62
  const red = boards(PAL.red, 0.4, 'x')
  // abutments
  for (const s of [-1, 1]) a.box(3.2, drop + 0.6, Wd + 1.6, masonry('#8f8a82'), { pos: [s * (len / 2 - 1.2), -drop - 0.4, 0] })
  // deck and trusses
  a.box(len, 0.3, Wd + 0.4, PAL.woodDark, { pos: [0, -0.3, 0] })
  a.box(len, 0.05, Wd - 0.2, '#6a5444', { pos: [0, 0.0, 0], bare: true })
  for (const s of [-1, 1]) {
    a.box(len - 0.4, Hw, 0.18, red, { pos: [0, 0.0, s * (Wd / 2)] })
    // inner face dark
    a.box(len - 0.6, Hw - 0.1, 0.05, '#3a2a22', { pos: [0, 0.05, s * (Wd / 2 - 0.12)], bare: true })
    for (let i = 0; i < 5; i++) {
      const x = -len / 2 + 4 + i * ((len - 8) / 4)
      a.box(1.0, 0.6, 0.06, '#2a1d18', { pos: [x, 1.9, s * (Wd / 2 + 0.07)] })
      a.box(1.2, 0.1, 0.16, '#f2eee6', { pos: [x, 1.85, s * (Wd / 2 + 0.1)] })
    }
    a.box(len, 0.24, 0.3, '#f2eee6', { pos: [0, -0.1, s * (Wd / 2 + 0.05)] })
  }
  // portals: white-trimmed gable fronts with dark openings
  for (const s of [-1, 1]) {
    a.push([s * (len / 2 - 0.1), 0, 0], (s * PI) / 2)
    a.box(Wd + 0.4, 0.3, 0.2, '#f2eee6', { pos: [0, Hw, 0.05] })
    for (const t of [-1, 1]) a.box(0.3, Hw, 0.22, '#f2eee6', { pos: [t * (Wd / 2), 0, 0.05] })
    a.pop()
  }
  gableEnds(a, len - 0.2, Wd + 0.4, Hw, P, red)
  gableRoof(a, len + 0.6, Wd + 0.4, Hw, P, 0.5, '#5a4038')
  const cols: LShape[] = [box(0, -0.15, 0, len / 2, 0.15, Wd / 2)]
  for (const s of [-1, 1]) cols.push(box(0, Hw / 2, s * (Wd / 2), len / 2 - 0.2, Hw / 2, 0.15))
  for (const s of [-1, 1]) cols.push(box(s * (len / 2 - 1.2), -drop / 2 - 0.3, 0, 1.6, drop / 2 + 0.3, Wd / 2 + 0.8))
  return cols
}

/**
 * The low plank bridge carrying the river lane, along local X (`len` m), deck top at local y = 0: stone
 * abutments, timber trestles standing on the ice, two log stringers, bare planks across (trodden clear of
 * snow), snow banked along the kerbs and a low post-and-rail each side.
 */
export function plankBridge(a: Asm, len: number, drop: number): LShape[] {
  const Wd = 3.6
  const wood = PAL.woodDark
  for (const s of [-1, 1]) a.box(2.6, drop + 0.5, Wd + 1.2, masonry('#8f8a82'), { pos: [s * (len / 2 - 1.0), -drop - 0.4, 0] })
  const nT = Math.max(1, Math.round((len - 4) / 5))
  for (let i = 1; i <= nT; i++) {
    const x = -len / 2 + 2 + (i * (len - 4)) / (nT + 1)
    for (const z of [-1.35, 1.35]) a.cyl(0.13, 0.15, drop + 0.1, 6, wood, { pos: [x, -drop - 0.2, z] })
    a.cbox(0.3, 0.24, Wd + 0.5, wood, { pos: [x, -0.56, 0] })
    a.beam([x, -drop + 0.1, -1.35], [x, -0.66, 1.35], [0.09, 0.11], wood)
  }
  for (const z of [-1.2, 1.2]) a.cbox(len, 0.26, 0.28, '#5a4434', { pos: [0, -0.3, z] })
  const nP = Math.floor(len / 0.42)
  for (let i = 0; i < nP; i++) {
    const x = -len / 2 + (i + 0.5) * (len / nP), j = a.r()
    a.cbox(len / nP - 0.05, 0.1, Wd - 0.15 + (j - 0.5) * 0.3, j < 0.5 ? '#8a6c50' : '#7a5f48', { pos: [x, -0.05 - j * 0.025, (j - 0.5) * 0.12], bare: true })
  }
  for (const s of [-1, 1]) a.cbox(len - 0.6, 0.1, 0.42, '#f4f6f8', { pos: [0, 0.02, s * (Wd / 2 - 0.32)], rot: [s * 0.25, 0, 0] })
  const nR = Math.max(2, Math.round(len / 2.75))
  for (const s of [-1, 1]) {
    for (let i = 0; i <= nR; i++) a.cbox(0.16, 1.0, 0.16, wood, { pos: [-len / 2 + 0.3 + (i * (len - 0.6)) / nR, 0.42, s * (Wd / 2)] })
    a.cbox(len - 0.4, 0.12, 0.12, '#6a5040', { pos: [0, 0.9, s * (Wd / 2)] })
    a.cbox(len - 0.4, 0.08, 0.08, '#6a5040', { pos: [0, 0.5, s * (Wd / 2)] })
  }
  const cols: LShape[] = [box(0, -0.15, 0, len / 2, 0.15, Wd / 2)]
  for (const s of [-1, 1]) cols.push(box(0, 0.45, s * (Wd / 2), len / 2 - 0.2, 0.5, 0.1))
  for (const s of [-1, 1]) cols.push(box(s * (len / 2 - 1.0), -drop / 2 - 0.3, 0, 1.3, drop / 2 + 0.3, Wd / 2 + 0.6))
  return cols
}

/**
 * The stone arch bridge over the brook, along local Z (`len` m): a humped deck rising `rise` m above its ends
 * (local y = 0 is the ground at both ends), one segmental arch `span` wide and `archH` high springing at
 * y = `spring` (just under the ice), low parapets with coping and splayed wing walls.
 * Returns the deck as boxes tilted along the hump (rx) plus the parapets.
 */
export function stoneBridge(a: Asm, len: number, rise: number, span: number, archH: number, spring: number): LShape[] {
  const Wd = 5.4
  const deckY = (z: number) => rise * Math.cos((PI * z) / len) ** 2
  const stone = masonry('#8c8a86')
  // the body: deck profile on top, the arch a notch in the outline (a hole touching the edge is dropped by the
  // triangulator), extruded across the width
  const sh = new THREE.Shape()
  const n = 16
  const base = spring - 1.2
  const ar = span / 2
  sh.moveTo(-len / 2 - 0.6, base)
  sh.lineTo(-ar, base)
  sh.lineTo(-ar, spring)
  for (let i = 1; i < 24; i++) {
    const t = PI - (i / 24) * PI
    sh.lineTo(Math.cos(t) * ar, spring + Math.sin(t) * archH)
  }
  sh.lineTo(ar, spring)
  sh.lineTo(ar, base)
  sh.lineTo(len / 2 + 0.6, base)
  for (let i = n; i >= 0; i--) {
    const z = -len / 2 + (i * len) / n
    sh.lineTo(z, deckY(z) - 0.02)
  }
  sh.closePath()
  const g = new THREE.ExtrudeGeometry(sh, { depth: Wd, bevelEnabled: false, curveSegments: 12 })
  a.add(g, stone, { pos: [-Wd / 2, 0, 0], rot: [0, PI / 2, 0] })
  // voussoirs ringing the arch on both faces, a keystone
  for (const s of [-1, 1])
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * PI
      const cz = Math.cos(t) * (ar + 0.22), cy = spring + Math.sin(t) * (archH + 0.22)
      const nrm = Math.atan2(Math.sin(t) * ar, Math.cos(t) * archH) // the ring's outward normal angle in (z, y)
      a.cbox(0.16, i === 5 ? 0.7 : 0.5, 0.42, i % 2 ? '#7f7c76' : '#9a968e', { pos: [s * (Wd / 2 + 0.04), cy, cz], rot: [PI / 2 - nrm, 0, 0] })
    }
  // parapets with coping, following the hump
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const z0 = -len / 2 + (i * len) / n, z1 = -len / 2 + ((i + 1) * len) / n
      const y0 = deckY(z0), y1 = deckY(z1)
      a.beam([s * (Wd / 2 - 0.2), y0 + 0.36, z0], [s * (Wd / 2 - 0.2), y1 + 0.36, z1], [0.4, 0.76], stone)
      a.beam([s * (Wd / 2 - 0.2), y0 + 0.8, z0], [s * (Wd / 2 - 0.2), y1 + 0.8, z1], [0.54, 0.16], '#a29e96')
    }
  // end piers with ball finials, and splayed wing walls at the four corners
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      a.box(0.62, 1.15, 0.62, stone, { pos: [s * (Wd / 2 - 0.2), -0.1, e * (len / 2 - 0.1)] })
      a.ball(0.42, 0.42, 0.42, '#a29e96', { pos: [s * (Wd / 2 - 0.2), 1.25, e * (len / 2 - 0.1)], w: 8, h: 5 })
      a.box(0.45, 0.85, 3.0, stone, { pos: [s * (Wd / 2 + 0.85), -0.45, e * (len / 2 + 0.9)], rot: s * e * 0.45 })
    }
  // deck colliders (boxes tilted along the hump) and parapet walls
  const cols: LShape[] = []
  const k = 8
  for (let i = 0; i < k; i++) {
    const z0 = -len / 2 + (i * len) / k, z1 = -len / 2 + ((i + 1) * len) / k
    const y0 = deckY(z0), y1 = deckY(z1)
    const L = Math.hypot(z1 - z0, y1 - y0)
    cols.push({ kind: 'box', x: 0, y: (y0 + y1) / 2 - 0.25, z: (z0 + z1) / 2, hx: Wd / 2 - 0.3, hy: 0.25, hz: L / 2 + 0.05, rx: -Math.atan2(y1 - y0, z1 - z0) })
  }
  for (const s of [-1, 1]) cols.push(box(s * (Wd / 2 - 0.2), rise * 0.5 + 0.45, 0, 0.26, rise * 0.5 + 0.55, len / 2))
  return cols
}

// ---------------------------------------------------------------------------------------------------------
// Little scenes

/** The scarecrow: patched coat, straw hands and hat, a red scarf flying. */
export function scarecrow(a: Asm): LShape[] {
  a.cyl(0.08, 0.1, 2.6, 6, PAL.woodDark, { pos: [0, -0.2, 0] })
  a.cbox(2.4, 0.1, 0.1, PAL.woodDark, { pos: [0, 1.75, 0] })
  a.box(0.8, 1.0, 0.45, '#4a5a7a', { pos: [0, 1.0, 0] }) // coat
  a.box(0.82, 0.25, 0.47, '#6b4a2e', { pos: [0, 1.0, 0] }) // belt of twine
  a.cbox(0.3, 0.3, 0.06, '#8a6a3a', { pos: [0.18, 1.35, 0.24] }) // patch
  for (const s of [-1, 1]) {
    a.cbox(0.9, 0.3, 0.32, '#4a5a7a', { pos: [s * 0.75, 1.75, 0] })
    a.add(new THREE.ConeGeometry(0.16, 0.45, 5), PAL.straw, { pos: [s * 1.35, 1.72, 0], rot: [0, 0, (s * PI) / 2] })
  }
  a.blob(0.5, 0.55, 0.5, '#e2c98e', { pos: [0, 2.45, 0], detail: 1, rough: 0.05 })
  for (const s of [-1, 1]) a.ball(0.07, 0.07, 0.04, '#24232a', { pos: [s * 0.1, 2.5, 0.23], w: 4, h: 3 })
  a.cyl(0.38, 0.4, 0.06, 10, '#6b4a2e', { pos: [0, 2.68, 0] })
  a.cyl(0.2, 0.24, 0.32, 8, '#6b4a2e', { pos: [0, 2.72, 0] })
  a.add(new THREE.TorusGeometry(0.24, 0.07, 5, 10), '#c42a2a', { pos: [0, 2.2, 0], rot: [PI / 2, 0, 0] })
  a.beam([0.15, 2.2, 0.2], [0.75, 1.95, 0.55], [0.18, 0.05], '#c42a2a')
  a.beam([0.75, 1.95, 0.55], [1.15, 2.05, 0.75], [0.16, 0.05], '#d23a2a')
  return [cyl(0, 1.2, 0, 0.35, 1.2)]
}

/** The ice-fishing spot: a hole in the river ice, a stool, a rod propped over it, a bucket and a lantern. */
export function fishingSpot(a: Asm): LShape[] {
  a.cyl(0.55, 0.55, 0.04, 14, '#1c2a33', { pos: [0, 0.02, 0], bare: true })
  a.add(new THREE.TorusGeometry(0.58, 0.08, 4, 14), '#e8f2f6', { pos: [0, 0.05, 0], rot: [PI / 2, 0, 0], bare: true })
  // stool
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * PI * 2
    a.beam([1.1 + Math.cos(ang) * 0.22, 0, -0.6 + Math.sin(ang) * 0.22], [1.1, 0.48, -0.6], 0.04, PAL.woodDark)
  }
  a.cyl(0.26, 0.26, 0.06, 10, PAL.wood, { pos: [1.1, 0.48, -0.6] })
  // rod on a forked stick, line into the hole
  a.beam([1.3, 0.0, 0.5], [1.3, 0.55, 0.5], 0.04, PAL.woodDark)
  a.beam([1.9, 0.08, 0.7], [0.1, 0.85, 0.15], 0.03, '#3a2c22')
  a.beam([0.1, 0.85, 0.15], [0.05, 0.05, 0.05], 0.006, '#d8d8d8')
  // bucket (with a fish), tackle box, lantern
  a.cyl(0.2, 0.17, 0.32, 10, '#7f8a8e', { pos: [0.2, 0, -1.0] })
  a.ball(0.32, 0.1, 0.1, '#9aa6b0', { pos: [0.2, 0.36, -1.0], rot: [0, 0, 0.6], w: 6, h: 4 })
  a.box(0.4, 0.22, 0.25, '#3d5a40', { pos: [1.6, 0, -1.2], rot: 0.4 })
  a.cbox(0.2, 0.28, 0.2, '#2b2a2e', { pos: [-0.6, 0.18, -0.8] })
  a.cbox(0.13, 0.18, 0.13, '#ffc070', { pos: [-0.6, 0.18, -0.8], glow: true, intensity: 2.6 })
  return []
}

/** The woodcutter's spot: a wide stump with an axe bitten into it, split logs, a sawhorse. */
export function woodcutter(a: Asm): LShape[] {
  const rings: ColorFn = (p, n, out) => {
    if (n.y > 0.7) out.set(Math.sin(Math.hypot(p.x, p.z) * 30) > 0.3 ? '#c9a77a' : '#b08e62')
    else out.set('#5e4a3a')
  }
  a.cyl(0.7, 0.85, 0.75, 10, rings, { pos: [0, -0.05, 0], bare: true })
  for (let i = 0; i < 5; i++) a.cone(0.25, 0.5, 4, '#5e4a3a', { pos: [Math.cos(i * 1.3) * 0.9, -0.1, Math.sin(i * 1.3) * 0.9], rot: [Math.sin(i) * 0.6, 0, Math.cos(i) * 0.6] })
  // the axe
  a.beam([0.1, 0.72, 0.0], [0.55, 1.45, 0.1], 0.06, '#a07a50')
  a.cbox(0.32, 0.12, 0.05, '#6a6c72', { pos: [0.08, 0.76, 0.0], rot: [0, 0, 0.6] })
  // chopping block and split logs scattered
  a.cyl(0.32, 0.34, 0.5, 8, rings, { pos: [1.6, 0, 0.6], bare: true })
  for (let i = 0; i < 9; i++) {
    const ang = i * 0.9
    a.add(new THREE.CylinderGeometry(0.13, 0.13, 0.6, 5, 1, false, 0, PI), '#8a6a4a', { pos: [1.4 + Math.cos(ang) * 1.2, 0.1, 0.3 + Math.sin(ang) * 1.0], rot: [PI / 2, ang, 0] })
  }
  // sawhorse with a log
  for (const s of [-1, 1]) {
    a.beam([-1.6 + s * 0.6, 0, -1.4], [-1.6 + s * 0.6, 0.9, -1.0], 0.07, PAL.woodDark)
    a.beam([-1.6 + s * 0.6, 0, -0.6], [-1.6 + s * 0.6, 0.9, -1.0], 0.07, PAL.woodDark)
  }
  a.add(new THREE.CylinderGeometry(0.22, 0.22, 2.0, 7), '#6a5240', { pos: [-1.6, 1.05, -1.0], rot: [0, 0, PI / 2] })
  return [cyl(0, 0.4, 0, 0.8, 0.4)]
}

/** A plain wooden bench. */
export function bench(a: Asm): LShape[] {
  for (const x of [-0.8, 0.8]) a.box(0.12, 0.45, 0.45, PAL.woodDark, { pos: [x, 0, 0] })
  a.box(1.9, 0.08, 0.5, PAL.wood, { pos: [0, 0.45, 0] })
  a.box(1.9, 0.4, 0.06, PAL.wood, { pos: [0, 0.6, -0.24], rot: [-0.15, 0, 0] })
  return []
}

/**
 * The farm gateway over the spoke path at the sector's mouth: two great timber posts on stone footings, a
 * crossbeam 5.4 m up with knee braces and a holly garland, a name board hanging below (clear height 4.6 m),
 * and lanterns at both ends. Local +Z faces the tree; the path runs along local Z.
 */
export function entryArch(a: Asm): { cols: LShape[]; board: V3 } {
  const X = 3.75, H = 5.6
  for (const s of [-1, 1]) {
    a.box(1.0, 0.7, 1.0, masonry('#8f8a82'), { pos: [s * X, -0.2, 0] })
    a.box(0.42, H, 0.42, PAL.woodDark, { pos: [s * X, 0.4, 0] })
    a.beam([s * X, H - 1.6, 0], [s * (X - 1.3), H - 0.2, 0], 0.2, PAL.wood)
    a.cbox(0.05, 0.5, 0.05, '#2b2a2e', { pos: [s * (X + 0.75), H - 0.05, 0.25] })
    a.cbox(0.28, 0.36, 0.28, '#2b2a2e', { pos: [s * (X + 0.75), H - 0.5, 0.25] })
    a.cbox(0.2, 0.26, 0.2, '#ffc070', { pos: [s * (X + 0.75), H - 0.5, 0.25], glow: true, intensity: 2.6 })
    a.cone(0.24, 0.16, 4, '#2b2a2e', { pos: [s * (X + 0.75), H - 0.32, 0.25], rot: PI / 4 })
  }
  a.cbox(2 * X + 2.2, 0.42, 0.46, PAL.woodDark, { pos: [0, H + 0.21, 0] })
  a.cbox(2 * X + 2.6, 0.12, 0.6, PAL.wood, { pos: [0, H + 0.48, 0] })
  // holly garland swagged along the beam, with berries
  for (let i = 0; i <= 14; i++) {
    const x = -X - 0.6 + (i / 14) * (2 * X + 1.2)
    const sag = Math.sin((i / 14) * PI * 3) ** 2 * 0.35
    a.blob(0.62, 0.42, 0.42, i % 2 ? '#2f4b33' : '#3a5a3a', { pos: [x, H - 0.05 - sag, 0.26], detail: 0, rough: 0.2 })
    if (i % 2 === 0) a.ball(0.12, 0.12, 0.12, '#c4262b', { pos: [x + 0.1, H - 0.2 - sag, 0.46], w: 5, h: 3 })
  }
  // the name board on two chains
  for (const s of [-1, 1]) a.cbox(0.04, 0.55, 0.04, '#3a3a3c', { pos: [s * 1.3, H - 0.27, 0] })
  a.cbox(3.3, 0.8, 0.12, '#7a5233', { pos: [0, H - 0.95, 0] })
  a.cbox(3.46, 0.1, 0.16, PAL.woodDark, { pos: [0, H - 0.52, 0] })
  a.cbox(3.46, 0.1, 0.16, PAL.woodDark, { pos: [0, H - 1.38, 0] })
  return { cols: [cyl(-X, H / 2, 0, 0.4, H / 2), cyl(X, H / 2, 0, 0.4, H / 2)], board: [0, H - 0.95, 0] }
}

/** A ladder leaning into an apple tree, with two baskets of apples at its foot. */
export function orchardLadder(a: Asm) {
  a.at([0, 0, 0], [-0.32, 0, 0], () => {
    for (const s of [-1, 1]) a.cbox(0.07, 3.6, 0.07, PAL.wood, { pos: [s * 0.24, 1.8, 0] })
    for (let i = 0; i < 9; i++) a.cbox(0.48, 0.05, 0.05, PAL.woodDark, { pos: [0, 0.3 + i * 0.38, 0] })
  })
  for (const [x, z] of [[0.9, 0.5], [1.5, -0.2]]) {
    a.cyl(0.32, 0.26, 0.38, 10, '#a07a50', { pos: [x, 0, z] })
    for (let k = 0; k < 6; k++) a.ball(0.17, 0.17, 0.17, k % 3 ? '#c0282c' : '#d9a03a', { pos: [x + Math.cos(k * 1.1) * 0.15, 0.4, z + Math.sin(k * 1.1) * 0.15], w: 6, h: 4 })
  }
}

/** The hay-bale fort's flag: a crooked pole with a red pennant. */
export function fortFlag(a: Asm) {
  a.cyl(0.04, 0.05, 3.4, 5, PAL.woodDark, { pos: [0, -0.2, 0] })
  a.cbox(0.9, 0.5, 0.03, '#c42a2a', { pos: [0.45, 2.85, 0], rot: [0, 0, -0.08] })
}

/** The broken fence bay: a leaning post and a rail fallen in the snow. */
export function brokenFence(a: Asm) {
  a.cyl(0.09, 0.11, 1.35, 6, PAL.woodDark, { pos: [-1.25, -0.1, 0], rot: [0.35, 0, 0.2] })
  a.beam([-1.2, 0.95, 0.2], [1.3, 0.12, 0.6], [0.11, 0.07], PAL.wood)
  a.beam([-0.6, 0.06, -0.5], [1.6, 0.06, 0.4], [0.11, 0.07], PAL.wood)
}

// ---------------------------------------------------------------------------------------------------------
// The downs: church, cottages, field barns

/** The village church: nave, west tower and a tall spire, lit windows. */
export function church(a: Asm) {
  const wall = masonry('#d6cdb8')
  a.box(8, 6.5, 15, wall, { pos: [0, -0.5, 0] })
  a.push([0, 0, 0], PI / 2)
  gableEnds(a, 15, 8, 6, 0.85, wall)
  gableRoof(a, 15, 8, 6, 0.85, 0.4, '#4f4a52', 0.3)
  a.pop()
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1])
      a.at([s * 4.05, 3.2, -5 + i * 3.2], (s * PI) / 2, () => {
        a.cbox(0.9, 2.2, 0.08, '#ffc37a', { glow: true, intensity: 2.2 })
        a.cone(0.45, 0.5, 4, '#ffc37a', { pos: [0, 1.1, 0], rot: PI / 4, glow: true, intensity: 2.2, scale: [1, 1, 0.15] })
      })
  // the tower and spire at the west end (+Z)
  a.box(4.6, 15, 4.6, wall, { pos: [0, -0.5, 9.0] })
  a.box(5.0, 0.6, 5.0, '#bdb3a0', { pos: [0, 14.4, 9.0] })
  for (const s of [-1, 1]) for (const t of [-1, 1]) a.cone(0.35, 1.4, 4, '#bdb3a0', { pos: [s * 2.2, 15.0, 9.0 + t * 2.2] })
  a.cone(2.3, 15, 8, '#4f4a52', { pos: [0, 15.0, 9.0] })
  a.cyl(0.05, 0.05, 1.6, 3, '#c9a23a', { pos: [0, 30.0, 9.0] })
  a.cbox(0.8, 0.1, 0.1, '#c9a23a', { pos: [0, 31.0, 9.0] })
  a.cbox(1.2, 1.2, 0.1, '#f1ece2', { pos: [0, 11.5, 11.35] })
  a.cbox(1.2, 2.4, 0.1, '#ffc37a', { pos: [0, 4.0, 11.35], glow: true, intensity: 2.0 })
}

/** A small cottage (variant changes proportions and colours). */
export function cottage(a: Asm, v: number): V3 {
  const W = 6 + (v % 3), D = 5 + (v % 2), E = 3.2
  const walls = ['#ece5d6', '#e6d6c0', '#d9cfbd', '#efe4d2'][v % 4]
  const roof = ['#4f4a52', '#5a4038', '#6a5040'][v % 3]
  a.box(W, E, D, masonry(walls), { pos: [0, -0.3, 0] })
  gableEnds(a, W, D, E - 0.3, 0.8, walls)
  const ridge = gableRoof(a, W, D, E - 0.3, 0.8, 0.4, roof, 0.28)
  for (const x of [-W / 4, W / 4]) windowZ(a, [x, 1.4, D / 2 + 0.04], 0.8, 0.9)
  a.push([0, 0, 0], PI)
  windowZ(a, [0, 1.4, D / 2 + 0.04], 0.8, 0.9)
  a.pop()
  a.box(0.8, ridge - E + 1.3, 0.8, masonry('#b9ae9c'), { pos: [W / 2 - 0.6, E - 0.5, 0] })
  return [W / 2 - 0.6, ridge + 0.9, 0]
}

/**
 * A shepherd's hut on iron wheels: a boarded green body, a curved roof, a lit window, a stable door at the top of
 * three steps, a stovepipe. Returns the pipe's top (for smoke).
 */
export function shepherdHut(a: Asm): V3 {
  const L = 3.6, W = 2.1, H = 1.85, y0 = 0.62
  const green = boards('#4e6a4c', 0.2, 'x')
  a.box(L, H, W, green, { pos: [0, y0, 0] })
  a.box(L + 0.1, 0.12, W + 0.1, '#e8e2d4', { pos: [0, y0 + H - 0.06, 0] })
  // the curved roof: a shallow arc of a cylinder along X, overhanging the ends
  a.add(new THREE.CylinderGeometry(1.3, 1.3, L + 0.4, 12, 1, true, 0.5, PI - 1), '#7d8388', { pos: [0, y0 + H - 0.62, 0], rot: [0, 0, PI / 2] })
  for (const s of [-1, 1]) a.cbox(0.06, 0.62, 1.9, green, { pos: [s * (L / 2 + 0.01), y0 + H + 0.22, 0] })
  // chassis and wheels
  for (const z of [-0.7, 0.7]) a.cbox(L + 0.5, 0.14, 0.14, PAL.woodDark, { pos: [0.1, 0.55, z] })
  for (const x of [-1.15, 1.15]) for (const s of [-1, 1]) {
    a.ccyl(0.34, 0.1, 10, '#3b3a3e', { pos: [x, 0.34, s * (W / 2 + 0.08)], rot: [PI / 2, 0, 0] })
    a.ccyl(0.08, 0.14, 6, '#5a5a60', { pos: [x, 0.34, s * (W / 2 + 0.1)], rot: [PI / 2, 0, 0] })
  }
  a.cbox(0.6, 0.08, 0.1, PAL.woodDark, { pos: [-L / 2 - 0.5, 0.5, 0], rot: [0, 0, -0.35] }) // the drawbar, resting
  // door, steps, window, stovepipe
  a.cbox(0.06, 1.45, 0.78, '#7a3a2a', { pos: [L / 2 + 0.04, y0 + 0.76, 0.25] })
  a.cbox(0.08, 0.06, 0.86, '#e8e2d4', { pos: [L / 2 + 0.05, y0 + 1.5, 0.25] })
  for (let i = 0; i < 3; i++) a.box(0.32, 0.08, 0.7, PAL.woodDark, { pos: [L / 2 + 0.2 + (2 - i) * 0.28, 0.1 + i * 0.18, 0.25] })
  a.cbox(0.7, 0.5, 0.06, '#ffcf8a', { pos: [-0.5, y0 + 1.05, W / 2 + 0.03], glow: true, intensity: 2.0 })
  a.cbox(0.82, 0.08, 0.12, '#e8e2d4', { pos: [-0.5, y0 + 0.77, W / 2 + 0.06] })
  a.cyl(0.07, 0.07, 0.9, 6, '#2e2d30', { pos: [-1.1, y0 + H + 0.4, -0.45] })
  a.cyl(0.12, 0.1, 0.1, 6, '#2e2d30', { pos: [-1.1, y0 + H + 1.3, -0.45] })
  return [-1.1, y0 + H + 1.5, -0.45]
}

/** A stone field barn on the downs. */
export function fieldBarn(a: Asm) {
  a.box(6, 3.2, 10, masonry('#a39a8a'), { pos: [0, -0.3, 0] })
  a.push([0, 0, 0], PI / 2)
  gableEnds(a, 10, 6, 2.9, 0.7, masonry('#a39a8a'))
  gableRoof(a, 10, 6, 2.9, 0.7, 0.4, '#5a4038', 0.25)
  a.pop()
  a.box(2.4, 2.4, 0.1, '#3a2620', { pos: [0, 0, 5.02] })
}

/** A circular dry-stone sheep fold, open on one side (stones as one ring with a gap). */
export function foldRing(a: Asm, R: number) {
  const n = 22
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * PI * 2, t1 = ((i + 1) / n) * PI * 2
    if (i === 0 || i === 1) continue // the gap
    a.beam([Math.cos(t0) * R, 0.5, Math.sin(t0) * R], [Math.cos(t1) * R, 0.5, Math.sin(t1) * R], [0.75, 1.1], masonry('#8c8a86'))
  }
}
