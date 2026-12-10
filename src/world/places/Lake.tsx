/**
 * The Frozen Lake (1 o'clock POI): a big round skating lake filling the pad, ringed by snowbanks and string
 * lights on poles, with a warming hut (glowing windows, stove, cocoa, a high bench outside), a skate rental
 * booth, a skate rack, an ice resurfacer parked by the hut, benches round the rink, a hockey corner, an
 * ice-fishing corner with a little shanty, a pier, a bonfire, a hot-cocoa cart, a bandstand gazebo, a toboggan
 * slide, a snow fort, two ice sculptures, a snowman, birches and reeds.
 * Almost everything is merged into a couple of dozen props (buildProp), so it costs a few dozen draw calls.
 * Local frame: origin at the pad centre, +Z toward the tree (where players arrive), +X to the right.
 */
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import * as THREE from 'three'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Detail, FONT_BODY, FONT_DISPLAY, type HidingSpot, NameSign } from './kit'
import { buildProp, glowMaterial, type Item, type Part, PropMesh, type Shape } from '../sectors/scatter'
import { noise, smoothstep } from '../sectors/biomes/util'
import { box, cone, cyl, decalMaterial, disc, dome, iceMaterial, ico, Props, rand, sheetMaterial, smokeMaterial, sph, stick, torus, type V3 } from '../sectors/lake/kit'
import { Marks, type Col } from '../sectors/lake/ice'
import { C, makeBirch, makeBirchClump, makeCattails, makeReeds, makeWillow, prism } from '../sectors/lake/props'
import { rng } from '../shape'
import { featureOn } from '../../features/flags'
import { CHALK, POI_STATIONS } from '../../features/lake/holes'
import { keepClearItems } from '../sectors/lake/corridor'
import { clockPos, faceTreeYaw } from '../../lib/config'

/**
 * The lake feature's ice fishing (build-lake.md): with it on, the corner's three holes are open stations (lanterns,
 * buckets, rests) and the rods are the feature's own; with it off, the corner is exactly as it was.
 */
const LAKE_FISHING = featureOn('lake')
/** poi-2's and poi-3's holes (FISH + these): old tip-up holes, open while the lake feature is on. */
const OPENED: [number, number][] = [[3.2, 1.6], [-2.4, -2.8]]
const opened = (dx: number, dz: number) => LAKE_FISHING && OPENED.some(([x, z]) => x === dx && z === dz)

const P = Math.PI
const B = (w: number, h: number, d: number, color: string, pos: V3, rot?: V3): Part => ({ geo: box(w, h, d), color, pos, rot })

/** The skating lake: centre, radius, ice height above the pad. */
const ICE = { x: 2, z: -5, r: 23, y: 0.06 }
/** Warming hut: centre and yaw (door, local +Z, faces the rink: world +X). */
const HUT = { x: -31, z: -3, yaw: P / 2, w: 8, d: 6, h: 3.6 }
/** Skate rack beside the hut, facing the rink. */
const RACK = { x: -26.5, z: 5.5, yaw: P / 2 }
const BOOTH = { x: -17, z: 23, yaw: 0.25 }
const RESURFACER = { x: -25, z: -9, yaw: P / 2 - 0.25 }
/** The ice-fishing hole in the fishing corner. */
const FISH = { x: 12, z: -19 }
const SHANTY = { x: 16.5, z: -20.5, yaw: -2.3 }
const BONFIRE = { x: 21, z: 21 }
const COCOA = { x: 13.5, z: 27.5, yaw: -0.6 }
/** Bandstand on the far shore, facing the rink. */
const GAZEBO = { x: -10, z: -37, yaw: Math.atan2(ICE.x + 10, ICE.z + 37) }
/** Toboggan slide: tower position; the chute runs along local +Z (here toward -X, past the fishing corner). */
const SLIDE = { x: 30, z: -28.5, yaw: -1.47, ph: 4.0 }
const FORT = { x: -24, z: 31, yaw: 0.27 }
const SWAN = { x: -2.6, z: 23.5 }
const FLAKE = { x: 6.6, z: 23.5 }
/** Big plough piles out past the benches: angle round the ice, distance from its centre, size. */
const PILES: [number, number, number][] = [
  [-35, 31, 2.2],
  [140, 31, 2.0],
  [40, 31, 2.1],
  [-100, 31, 1.9],
]

/** local (x, z) of something placed at (bx, bz) with yaw, offset (lx, lz) in its own frame */
const rot = (bx: number, bz: number, lx: number, lz: number, yaw: number): [number, number] => [bx + lx * Math.cos(yaw) + lz * Math.sin(yaw), bz - lx * Math.sin(yaw) + lz * Math.cos(yaw)]
const rot3 = (o: { x: number; z: number; yaw: number }, lx: number, ly: number, lz: number): V3 => {
  const [x, z] = rot(o.x, o.z, lx, lz, o.yaw)
  return [x, ly, z]
}
const iceAt = (deg: number, r: number): [number, number] => [ICE.x + Math.cos(deg * (P / 180)) * r, ICE.z + Math.sin(deg * (P / 180)) * r]
const pileAt = ([deg, r]: [number, number, number]) => iceAt(deg, r)
/** where the toboggan chute's run-out ends (local z 14) */
const SLIDE_END = rot(SLIDE.x, SLIDE.z, 0, 14, SLIDE.yaw)

const HUT_BENCH = rot(HUT.x, HUT.z, -HUT.w / 2 - 0.5, -0.5, HUT.yaw)
const RACK_BEHIND = rot(RACK.x, RACK.z, 0, -0.78, RACK.yaw)

/** Hiding places for a locked gift, in this POI's local frame. */
export const SPOTS: HidingSpot[] = [
  { id: 'fishing-hole', label: 'Beside the ice-fishing hole, next to the bucket', x: FISH.x - 0.95, y: ICE.y, z: FISH.z + 1.1 },
  { id: 'hut-bench', label: 'Under the high bench outside the warming hut', x: HUT_BENCH[0], y: 0, z: HUT_BENCH[1] },
  { id: 'skate-rack', label: 'Behind the rack of skates by the warming hut', x: RACK_BEHIND[0], y: 0, z: RACK_BEHIND[1] },
]

// ---------------------------------------------------------------------------------------------------------
// the ice and its marks

function iceSheet() {
  const K = 9, N = 84
  const pos: number[] = [], col: number[] = []
  const c = new THREE.Color()
  const clear = new THREE.Color(0.3, 0.67, 0.86), deep = new THREE.Color(0.15, 0.43, 0.65), frost = new THREE.Color(0.78, 0.91, 0.97), dust = new THREE.Color(0.86, 0.94, 0.98)
  const edge = (a: number) => ICE.r * (1 + 0.025 * Math.sin(a * 3 + 1) + 0.018 * Math.sin(a * 7 + 2))
  const V = (k: number, j: number): V3 => {
    const a = (j / N) * P * 2
    const r = edge(a) * (k / K)
    return [ICE.x + Math.cos(a) * r, k === K ? -0.03 : ICE.y, ICE.z + Math.sin(a) * r]
  }
  const put = (p: V3, f: number) => {
    pos.push(...p)
    const n = noise(p[0] * 0.08 + 3, p[2] * 0.08 - 1)
    c.copy(clear).lerp(deep, smoothstep(-0.1, 0.5, n) * 0.75 * (1 - f * 0.5))
    c.lerp(frost, smoothstep(0.82, 1, f) * 0.85)
    c.lerp(dust, smoothstep(0.4, 0.8, noise(p[0] * 0.03 + p[2] * 0.02, p[2] * 0.1)) * 0.25)
    col.push(c.r, c.g, c.b)
  }
  for (let k = 0; k < K; k++)
    for (let j = 0; j < N; j++) {
      const a = V(k, j), b = V(k, j + 1), cc = V(k + 1, j), d = V(k + 1, j + 1)
      const f0 = k / K, f1 = (k + 1) / K
      if (k > 0) {
        put(a, f0)
        put(cc, f1)
        put(b, f0)
      }
      put(b, f0)
      put(cc, f1)
      put(d, f1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  if (g.attributes.normal.getY(0) < 0) {
    const p = g.attributes.position.array as Float32Array, cl = g.attributes.color.array as Float32Array
    for (let i = 0; i < p.length; i += 9)
      for (let q = 0; q < 3; q++) {
        ;[p[i + 3 + q], p[i + 6 + q]] = [p[i + 6 + q], p[i + 3 + q]]
        ;[cl[i + 3 + q], cl[i + 6 + q]] = [cl[i + 6 + q], cl[i + 3 + q]]
      }
    g.computeVertexNormals()
  }
  g.computeBoundingSphere()
  return g
}

/** skate loops: centre x, z, half-width, half-depth, figure-eight? */
const LOOPS: [number, number, number, number, number][] = [
  [9, 9, 7, 4, 0],
  [-6, 11, 5, 3, 1],
  [15, 2, 5, 6, 0],
  [13, -7, 4, 3, 0],
  [-8, -16, 6, 5, 0],
  [-3, -22, 4, 2.5, 1],
  [3, 7, 8, 5, 1],
  [17, 10, 3, 2.5, 0],
  [-13, -12, 4, 3, 0],
  [5, -13, 4, 3, 0],
  [0, 13, 6, 2.5, 0],
]

function iceMarks() {
  const m = new Marks()
  const y = ICE.y + 0.02
  const white: Col = [0.97, 0.99, 1]
  const R = rng(5301)
  for (const [cx, cz, A, Bv, eight] of LOOPS) {
    const ph = R() * 6
    const pts: [number, number][] = []
    for (let i = 0; i <= 80; i++) {
      const t = (i / 80) * P * 2
      let x = cx + A * Math.sin(t + ph), z = cz + Bv * (eight ? Math.sin(2 * (t + ph)) : Math.cos(t + ph)) + 0.2 * Math.sin(t * 9 + cx)
      const f = Math.hypot(x - FISH.x, z - FISH.z)
      if (f < 6.5) {
        x = FISH.x + ((x - FISH.x) * 6.5) / f
        z = FISH.z + ((z - FISH.z) * 6.5) / f
      }
      const d = Math.hypot(x - ICE.x, z - ICE.z)
      if (d > ICE.r - 2.5) {
        x = ICE.x + ((x - ICE.x) * (ICE.r - 2.5)) / d
        z = ICE.z + ((z - ICE.z) * (ICE.r - 2.5)) / d
      }
      pts.push([x, z])
    }
    m.ribbon(pts, 0.1 + R() * 0.06, () => y, white)
  }
  // the hockey corner: a cleared rectangle with a red centre line, blue creases and a face-off ring
  {
    const x0 = -15.5, x1 = 3.5, z0 = -6.2, z1 = 4.2
    m.poly([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y - 0.004, [0.88, 0.95, 0.99])
    m.ribbon([[(x0 + x1) / 2, z0 + 0.2], [(x0 + x1) / 2, z1 - 0.2]], 0.28, () => y + 0.002, [0.78, 0.22, 0.17])
    for (const gx of [x0 + 1.3, x1 - 1.3]) {
      const pts: [number, number][] = []
      for (let i = 0; i <= 10; i++) {
        const a = -P / 2 + (i / 10) * P
        pts.push([gx + (gx < 0 ? 1 : -1) * Math.cos(a) * 1.4, -1 + Math.sin(a) * 1.4])
      }
      m.poly(pts, y + 0.001, [0.62, 0.78, 0.95])
    }
    m.ring((x0 + x1) / 2, -1, 1.8, 1.95, y + 0.003, [0.23, 0.44, 0.77])
  }
  // the fishing hole and old refrozen holes, cracks round the corner
  {
    m.poly(Array.from({ length: 16 }, (_, i): [number, number] => [FISH.x + Math.cos((i / 16) * P * 2) * 0.5, FISH.z + Math.sin((i / 16) * P * 2) * 0.5]), y + 0.004, [0.05, 0.18, 0.24], [0.02, 0.1, 0.14])
    for (const [dx, dz] of [[3.2, 1.6], [-2.4, -2.8], [5.6, -2.2], [1.2, 4.4]]) {
      if (opened(dx, dz)) {
        m.poly(Array.from({ length: 16 }, (_, i): [number, number] => [FISH.x + dx + Math.cos((i / 16) * P * 2) * 0.5, FISH.z + dz + Math.sin((i / 16) * P * 2) * 0.5]), y + 0.004, [0.05, 0.18, 0.24], [0.02, 0.1, 0.14])
        continue
      }
      m.poly(Array.from({ length: 12 }, (_, i): [number, number] => [FISH.x + dx + Math.cos((i / 12) * P * 2) * 0.42, FISH.z + dz + Math.sin((i / 12) * P * 2) * 0.42]), y + 0.003, [0.36, 0.6, 0.72])
      m.ring(FISH.x + dx, FISH.z + dz, 0.42, 0.47, y + 0.004, [0.62, 0.8, 0.9], 12)
    }
    for (let k = 0; k < 7; k++) {
      let a = R() * P * 2, x = FISH.x + Math.cos(a) * 2, z = FISH.z + Math.sin(a) * 2
      const pts: [number, number][] = [[x, z]]
      for (let s = 0; s < 6; s++) {
        a += (R() - 0.5) * 0.9
        x += Math.cos(a) * (0.7 + R())
        z += Math.sin(a) * (0.7 + R())
        if (Math.hypot(x - ICE.x, z - ICE.z) > ICE.r - 1) break
        pts.push([x, z])
      }
      if (pts.length > 2) m.ribbon(pts, 0.05, () => y + 0.004, [0.24, 0.5, 0.6])
    }
  }
  const g = m.geometry()
  g.computeBoundingSphere()
  return g
}

// ---------------------------------------------------------------------------------------------------------
// buildings and machines (each in its own frame, +Z = front)

/**
 * The warming hut, door at +Z: walls with a door gap, windows that glow, gable roof, stove, benches. Returns
 * the shell (seen from anywhere) and the interior plus the clutter round it (drawn only up close).
 */
function makeHut() {
  const { w: W, d: D, h: H } = HUT
  const red = '#a8443a', trim = '#efe4d2', wood = '#c9a07a', dark = '#7a5236'
  const R = rand(73)
  const parts: Part[] = [B(W - 0.1, 0.1, D - 0.1, dark, [0, 0.05, 0])]
  const inner: Part[] = []
  // walls (door gap 2.4 m in the front)
  parts.push(B(W, H, 0.2, red, [0, H / 2, -D / 2 + 0.1]))
  for (const sx of [-1, 1]) parts.push(B(0.2, H, D, red, [sx * (W / 2 - 0.1), H / 2, 0]))
  const side = (W - 2.4) / 2
  for (const sx of [-1, 1]) parts.push(B(side, H, 0.2, red, [sx * (W / 2 - side / 2), H / 2, D / 2 - 0.1]))
  parts.push(B(2.4, H - 2.8, 0.2, red, [0, 2.8 + (H - 2.8) / 2, D / 2 - 0.1]))
  // plank lines
  for (let k = 0; k < 9; k++) {
    const y = 0.4 + k * 0.38
    parts.push(B(W + 0.02, 0.03, 0.02, '#8a3a32', [0, y, -D / 2 - 0.01]))
    for (const sx of [-1, 1]) parts.push(B(0.02, 0.03, D, '#8a3a32', [sx * (W / 2 + 0.01), y, 0]))
  }
  // white trim at the corners and round the door
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B(0.26, H, 0.26, trim, [(sx * W) / 2, H / 2, (sz * D) / 2]))
  for (const sx of [-1, 1]) parts.push(B(0.14, 2.8, 0.1, trim, [sx * 1.25, 1.4, D / 2 + 0.02]))
  parts.push(B(2.64, 0.14, 0.1, trim, [0, 2.85, D / 2 + 0.02]))
  // double doors swung open, wreath, name board (lettering is a Text)
  for (const s of [-1, 1]) {
    parts.push(B(1.0, 2.6, 0.07, dark, [s * 1.88, 1.35, D / 2 + 0.08]))
    parts.push(B(0.9, 0.08, 0.04, '#3a3d46', [s * 1.88, 2.15, D / 2 + 0.13]))
    parts.push(B(0.9, 0.08, 0.04, '#3a3d46', [s * 1.88, 0.55, D / 2 + 0.13]))
  }
  parts.push(B(2.2, 0.46, 0.06, wood, [0, 3.18, D / 2 + 0.04]))
  parts.push({ geo: torus(0.26, 0.09, 6, 14), color: '#2f5a3a', pos: [-1.95, 2.5, D / 2 + 0.16] })
  parts.push({ geo: sph(0.06, 6, 4), color: '#c8213a', pos: [-1.95, 2.25, D / 2 + 0.24] })
  // windows: glowing panes in white frames on every wall, with sills
  const win = (x: number, z: number, ry: number, w = 1.1) => {
    parts.push({ geo: box(w, 0.85, 0.24), color: '#ffcf8a', glow: true, intensity: 2.2, pos: [x, 1.9, z], rot: [0, ry, 0] })
    parts.push({ geo: box(0.08, 0.95, 0.3), color: trim, pos: [x, 1.9, z], rot: [0, ry, 0] })
    parts.push({ geo: box(w + 0.1, 0.08, 0.3), color: trim, pos: [x, 1.9, z], rot: [0, ry, 0] })
    parts.push({ geo: box(w + 0.2, 0.1, 0.42), color: trim, pos: [x, 1.42, z], rot: [0, ry, 0] })
  }
  win(-W / 2 + 0.1, -0.5, P / 2)
  win(W / 2 - 0.1, -0.5, P / 2)
  win(-2.6, D / 2 - 0.1, 0, 0.9)
  win(2.6, D / 2 - 0.1, 0, 0.9)
  win(-1.6, -D / 2 + 0.1, 0)
  win(1.8, -D / 2 + 0.1, 0)
  // roof: ridge along x, two slabs falling to the front and back eaves, gable triangles, a ridge cap
  const rise = 1.9, ov = 0.55
  const ta = rise / (D / 2), a = Math.atan(ta)
  for (const sz of [-1, 1]) {
    const len = Math.hypot(D / 2 + ov, rise + ov * ta)
    parts.push(B(W + 1.1, 0.22, len, '#5c3a2c', [0, (2 * H + rise - ov * ta) / 2 + 0.11, (sz * (D / 2 + ov)) / 2], [sz * a, 0, 0]))
  }
  parts.push(B(W + 1.15, 0.2, 0.3, '#4a2e22', [0, H + rise + 0.12, 0]))
  for (const sx of [-1, 1]) parts.push({ geo: prism(0.16, rise, D), color: '#e8dcc8', pos: [sx * (W / 2 - 0.05), H, 0] })
  // icicles along the front eave
  for (let k = 0; k < 18; k++) {
    const x = -W / 2 - 0.3 + k * ((W + 0.6) / 17)
    const len = R.range(0.15, 0.55)
    parts.push({ geo: cone(0.045, len, 5), color: '#cdeef8', pos: [x, H - ov * ta - len / 2 + 0.02, D / 2 + ov - 0.05], rot: [P, 0, 0] })
  }
  // outside, along the left wall: the high bench (seat 1 m up: room for a gift beneath), cushion and skates
  {
    const hx = -W / 2 - 0.5, hz = -0.5
    inner.push(B(0.7, 0.08, 3.0, wood, [hx, 1.0, hz]))
    for (const lz of [-1.4, 1.4]) {
      for (const lx of [-0.28, 0.28]) inner.push(B(0.08, 0.96, 0.08, dark, [hx + lx, 0.48, hz + lz]))
      inner.push(B(0.62, 0.06, 0.05, dark, [hx, 0.6, hz + lz]))
    }
    inner.push(B(0.05, 0.2, 3.0, wood, [-W / 2 - 0.04, 1.2, hz]))
    inner.push(B(0.5, 0.1, 0.7, '#b3203a', [hx, 1.09, hz - 0.85]))
    inner.push(B(0.24, 0.22, 0.1, '#f4efe4', [hx - 0.05, 1.15, hz + 0.6], [0, 0.3, 0]))
    inner.push(B(0.24, 0.22, 0.1, '#f4efe4', [hx + 0.1, 1.15, hz + 0.75], [0, 0.2, 0]))
  }
  // inside: a low bench along the back wall with cushions, a tie beam with the hanging lantern
  {
    const bx = -1.5, bz = -D / 2 + 0.45
    inner.push(B(3.6, 0.08, 0.6, wood, [bx, 0.46, bz]))
    for (const lx of [-1.7, 1.7]) inner.push(B(0.08, 0.42, 0.5, dark, [bx + lx, 0.21, bz]))
    inner.push(B(3.6, 0.4, 0.06, wood, [bx, 0.85, bz - 0.28]))
    inner.push(B(0.9, 0.12, 0.5, '#b3203a', [bx - 1.0, 0.56, bz + 0.02]))
    inner.push(B(0.7, 0.16, 0.45, '#2f5a3a', [bx + 0.9, 0.58, bz + 0.03]))
    inner.push(B(0.14, 0.14, D - 0.2, dark, [0, H - 0.07, 0]))
    inner.push(stick([0, H - 0.14, 0.4], [0, H - 0.7, 0.4], 0.012, 0.012, '#3a3d46', 3))
    inner.push({ geo: box(0.22, 0.3, 0.22), color: '#ffcf8a', glow: true, intensity: 2.8, pos: [0, H - 0.88, 0.4] })
  }
  // pot-belly stove with a glowing door, its pipe running into the stone chimney on the back wall
  inner.push({ geo: cyl(0.38, 0.42, 0.85, 10), color: '#2f3036', pos: [3.0, 0.55, -2.0] })
  inner.push({ geo: cyl(0.46, 0.46, 0.06, 10), color: '#2f3036', pos: [3.0, 1.0, -2.0] })
  inner.push({ geo: box(0.3, 0.22, 0.05), color: '#ff8a3a', glow: true, intensity: 3.0, pos: [3.0, 0.5, -1.58] })
  inner.push(stick([3.0, 1.0, -2.0], [3.0, 2.2, -2.0], 0.1, 0.1, '#2f3036', 8))
  inner.push(stick([3.0, 2.2, -2.0], [3.0, 2.2, -D / 2 + 0.1], 0.1, 0.1, '#2f3036', 8))
  inner.push({ geo: cyl(0.12, 0.14, 0.18, 10), color: '#c9a23a', pos: [2.8, 1.12, -1.9] })
  {
    const cx = 3.0, cz = -D / 2 - 0.4
    parts.push(B(1.0, 6.5, 0.8, '#8d8a88', [cx, 3.25, cz]))
    parts.push(B(1.2, 0.2, 1.0, '#6f6c6b', [cx, 6.55, cz]))
    parts.push(B(0.56, 0.3, 0.44, '#3a3836', [cx, 6.8, cz]))
    for (let k = 0; k < 16; k++) {
      const y = 0.3 + k * 0.4 + R.range(-0.08, 0.08)
      const sx = (k % 2 ? 1 : -1) * R.range(0.12, 0.32)
      parts.push(B(R.range(0.28, 0.42), R.range(0.16, 0.24), 0.84, R.pick(['#a29f9b', '#7d7a77', '#b3aea8', '#94908c']), [cx + sx, y, cz]))
      parts.push(B(1.04, R.range(0.16, 0.24), R.range(0.25, 0.4), R.pick(['#a29f9b', '#7d7a77', '#b3aea8']), [cx, y + 0.2, cz + (k % 2 ? 0.2 : -0.2)]))
    }
  }
  // cocoa counter along the right wall: mugs, a pot, a menu board
  inner.push(B(0.7, 0.9, 2.0, wood, [W / 2 - 0.55, 0.45, 1.2]))
  inner.push(B(0.8, 0.06, 2.1, dark, [W / 2 - 0.55, 0.92, 1.2]))
  for (let k = 0; k < 5; k++) inner.push({ geo: cyl(0.06, 0.05, 0.12, 8), color: ['#c8213a', '#f2efe6', '#2f5a3a', '#3b6fc4', '#d1a23c'][k], pos: [W / 2 - 0.55, 1.01, 0.5 + k * 0.32] })
  inner.push({ geo: cyl(0.14, 0.16, 0.28, 10), color: '#9aa0aa', pos: [W / 2 - 0.5, 1.09, 2.0] })
  inner.push(B(0.05, 0.8, 1.1, '#2b3a32', [W / 2 - 0.13, 2.1, 1.2]))
  // coats and scarves on hooks by the door
  for (let k = 0; k < 4; k++) inner.push(B(0.14, 0.7, 0.38, ['#3b6fc4', '#c8213a', '#d1a23c', '#2f5a3a'][k], [-W / 2 + 0.3, 1.6, 0.4 + k * 0.5], [0.05 * k, 0, 0]))
  // a lantern by the door
  parts.push(B(0.06, 0.06, 0.32, '#3a3d46', [1.75, 2.2, D / 2 + 0.2]))
  parts.push({ geo: box(0.16, 0.22, 0.16), color: C.glow, glow: true, intensity: 2.8, pos: [1.75, 2.0, D / 2 + 0.36] })
  // firewood stacked along the right wall outside: bark-dark logs with pale cut ends
  inner.push(B(0.58, 1.0, 2.5, '#5e4230', [W / 2 + 0.42, 0.5, -0.6]))
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 7; k++) {
      const z = -1.72 + k * 0.36 + (r % 2 ? 0.18 : 0)
      if (z > 0.55) continue
      const y = 0.15 + r * 0.25
      inner.push({ geo: cyl(0.13, 0.13, 0.6, 6).rotateZ(P / 2), color: '#6e4c34', pos: [W / 2 + 0.42, y, z] })
      inner.push({ geo: disc(0.11, 6).rotateZ(-P / 2), color: R.pick(['#d8b483', '#c9a070', '#e0c08e']), pos: [W / 2 + 0.725, y, z] })
    }
  parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [0, -0.05, -D / 2 - 0.5], scale: [W / 2 + 0.4, 0.6, 1.0] })
  parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [W / 2 + 0.5, -0.05, 1.6], scale: [0.9, 0.55, 1.1] })
  // a porch deck in front of the door
  parts.push(B(3.4, 0.14, 1.4, dark, [0, 0.07, D / 2 + 0.7]))
  return { shell: buildProp(parts), inner: buildProp(inner) }
}

/** The skate rental booth: a teal kiosk with a striped awning, a lit counter, skates on the walls (shell + contents). */
function makeBooth() {
  const parts: Part[] = []
  const inner: Part[] = []
  const teal = '#3f8f8c', trim = '#f2efe6'
  parts.push(B(3.4, 2.7, 2.4, teal, [0, 1.35, 0]))
  parts.push(B(3.9, 0.18, 2.9, '#3a4a52', [0, 2.8, 0]))
  parts.push(B(2.6, 1.1, 0.12, '#2a2522', [0, 1.65, 1.17]))
  parts.push({ geo: box(2.5, 0.12, 0.05), color: '#ffcf8a', glow: true, intensity: 2.2, pos: [0, 2.1, 1.2] })
  parts.push(B(2.9, 0.08, 0.55, '#c9a07a', [0, 1.1, 1.38]))
  for (const sx of [-1, 1]) parts.push(B(0.14, 2.7, 0.14, trim, [sx * 1.7, 1.35, 1.2]))
  // striped awning
  for (let k = 0; k < 8; k++) parts.push(B(0.42, 0.06, 1.2, k % 2 ? trim : '#c8382c', [-1.47 + k * 0.42, 2.48, 1.7], [0.42, 0, 0]))
  parts.push(B(3.4, 0.16, 0.06, '#c8382c', [0, 2.2, 2.25]))
  // the sign board on the roof (lettering is a Text)
  parts.push(B(2.6, 0.62, 0.1, '#2f5f73', [0, 3.3, 0.6]))
  for (const sx of [-1, 1]) parts.push(B(0.08, 0.5, 0.08, '#3a4a52', [sx * 1.1, 2.95, 0.6]))
  // skates hanging on both side walls, a pair on the counter
  for (const sx of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const z = -0.7 + k * 0.45
      inner.push(B(0.1, 0.22, 0.24, k % 2 ? '#2b2b30' : '#f4efe4', [sx * 1.78, 1.5 - (k % 2) * 0.35, z]))
      inner.push(B(0.012, 0.03, 0.3, '#c8ccd4', [sx * 1.8, 1.37 - (k % 2) * 0.35, z]))
    }
  inner.push(B(0.1, 0.22, 0.24, '#f4efe4', [-0.4, 1.25, 1.4]))
  inner.push(B(0.1, 0.22, 0.24, '#f4efe4', [-0.25, 1.25, 1.42]))
  // a chalkboard sign out front, a stool
  inner.push(B(0.7, 0.9, 0.05, '#2b3a32', [1.0, 0.55, 2.3], [-0.25, 0.3, 0]))
  inner.push(B(0.7, 0.9, 0.05, '#2b3a32', [1.1, 0.55, 2.62], [0.25, 0.3, 0]))
  inner.push({ geo: cyl(0.2, 0.2, 0.06, 8), color: '#c9a07a', pos: [-1.2, 0.65, 1.9] })
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * P * 2
    inner.push(stick([-1.2 + Math.cos(a) * 0.16, 0, 1.9 + Math.sin(a) * 0.16], [-1.2 + Math.cos(a) * 0.1, 0.63, 1.9 + Math.sin(a) * 0.1], 0.02, 0.02, '#7a5236', 4))
  }
  parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [-1.9, -0.05, -0.6], scale: [0.9, 0.55, 1.6] })
  return { shell: buildProp(parts), inner: buildProp(inner) }
}

/** The skate rack: boots hanging in two rows on a board between posts, a little roof (faces +Z). */
function makeRack() {
  const parts: Part[] = [
    B(0.12, 1.45, 0.12, '#7a5236', [-0.95, 0.72, 0]),
    B(0.12, 1.45, 0.12, '#7a5236', [0.95, 0.72, 0]),
    B(2.1, 1.15, 0.06, '#c9a07a', [0, 0.72, -0.08]),
    B(2.1, 0.1, 0.12, '#7a5236', [0, 1.3, 0.02]),
    B(2.3, 0.08, 0.3, '#7a5236', [0, 1.44, -0.02]),
  ]
  ;[-0.72, -0.36, 0, 0.36, 0.72].forEach((x, i) => {
    for (const dx of [-0.07, 0.07]) {
      const y = 0.95 - (i % 2) * 0.35
      parts.push(B(0.1, 0.24, 0.22, i === 2 ? '#2b2b30' : '#f4efe4', [x + dx, y, 0.12], [0.1 * Math.sign(dx), 0, 0]))
      parts.push(B(0.02, 0.03, 0.3, '#c8ccd4', [x + dx, y - 0.14, 0.14]))
    }
  })
  return buildProp(parts)
}

/** An ice resurfacer parked by the hut (faces +Z): blue chassis, white tank, seat and wheel, beacon. */
function makeResurfacer() {
  const blue = '#3b6fc4', white = '#eceff2', dark = '#22252c'
  const parts: Part[] = [
    B(1.7, 0.55, 3.3, blue, [0, 0.62, 0]),
    B(1.6, 1.05, 1.9, white, [0, 1.42, -0.55]),
    { geo: cyl(0.8, 0.8, 1.9, 12, false).rotateX(P / 2), color: white, pos: [0, 1.95, -0.55], scale: [1, 0.35, 1] },
    B(1.6, 0.75, 1.0, blue, [0, 1.15, 1.1]),
    B(1.72, 0.12, 3.34, '#c8382c', [0, 0.95, 0]),
    B(0.6, 0.12, 0.55, dark, [0, 1.98, 0.65]),
    B(0.6, 0.5, 0.1, dark, [0, 2.2, 0.38]),
    stick([0, 1.55, 1.25], [0, 2.05, 1.0], 0.025, 0.025, dark, 4),
    { geo: torus(0.18, 0.025, 4, 12).rotateX(-1.1), color: dark, pos: [0, 2.08, 0.98] },
    B(1.8, 0.4, 0.55, '#9aa0aa', [0, 0.3, -1.9]),
    B(1.8, 0.06, 0.3, '#f2f2ee', [0, 0.05, -2.2]),
  ]
  for (const sx of [-0.88, 0.88]) for (const sz of [-1.1, 1.15]) parts.push({ geo: cyl(0.36, 0.36, 0.26, 12).rotateZ(P / 2), color: dark, pos: [sx, 0.36, sz] })
  for (const sx of [-0.55, 0.55]) parts.push({ geo: box(0.22, 0.14, 0.04), color: '#fff2c8', glow: true, intensity: 2.6, pos: [sx, 1.2, 1.62] })
  parts.push({ geo: cyl(0.1, 0.12, 0.16, 8), color: '#ff9a2a', glow: true, intensity: 2.6, pos: [0, 2.55, -0.9] })
  parts.push({ geo: cyl(0.06, 0.06, 0.25, 6), color: dark, pos: [0, 2.37, -0.9] })
  return buildProp(parts)
}

/** The bandstand (front +Z): an octagonal deck with white posts and rails, a green roof ringed with bulbs (shell + band props). */
function makeGazebo() {
  const parts: Part[] = []
  const inner: Part[] = []
  const white = '#efe8dc', green = '#2f5a4a', wood = '#b58b62'
  const R8 = P / 8
  parts.push({ geo: cyl(3.3, 3.4, 0.4, 8).rotateY(R8), color: white, pos: [0, 0.2, 0] })
  parts.push({ geo: cyl(3.2, 3.2, 0.03, 8).rotateY(R8), color: wood, pos: [0, 0.41, 0] })
  parts.push(B(1.9, 0.2, 0.45, white, [0, 0.1, 3.36]))
  parts.push(B(1.9, 0.03, 0.45, wood, [0, 0.215, 3.36]))
  // posts at the octagon's corners, rails on every side but the front
  for (let k = 0; k < 8; k++) {
    const t = R8 + (k * P) / 4
    parts.push({ geo: cyl(0.08, 0.1, 2.7, 6), color: white, pos: [Math.sin(t) * 3.0, 1.75, Math.cos(t) * 3.0] })
    parts.push(B(0.24, 0.12, 0.24, white, [Math.sin(t) * 3.0, 3.0, Math.cos(t) * 3.0], [0, t, 0]))
    if (k === 7) continue
    const f = ((k + 1) * P) / 4
    const mx = Math.sin(f) * 2.77, mz = Math.cos(f) * 2.77
    parts.push(B(2.3, 0.08, 0.1, white, [mx, 1.35, mz], [0, f, 0]))
    parts.push(B(2.3, 0.06, 0.08, white, [mx, 0.55, mz], [0, f, 0]))
    for (let i = -2; i <= 2; i++) parts.push(B(0.05, 0.8, 0.05, white, [mx + Math.cos(f) * i * 0.4, 0.95, mz - Math.sin(f) * i * 0.4]))
  }
  // fascia and the eight-sided roof with a finial
  parts.push({ geo: cyl(3.2, 3.2, 0.3, 8, true).rotateY(R8), color: white, pos: [0, 3.18, 0] })
  parts.push({ geo: cone(3.9, 2.1, 8).rotateY(R8), color: green, pos: [0, 4.38, 0] })
  parts.push({ geo: cone(3.0, 1.62, 8).rotateY(R8), color: C.snow, pos: [0, 4.69, 0] })
  for (let k = 0; k < 8; k++) {
    const t = R8 + (k * P) / 4
    parts.push({ geo: dome(1, 6, 2), color: C.snow, pos: [Math.sin(t) * 3.05, 3.86, Math.cos(t) * 3.05], rot: [0, t, 0], scale: [0.5, 0.12, 0.4] })
  }
  parts.push({ geo: sph(0.17, 8, 6), color: '#c9a23a', pos: [0, 5.48, 0] })
  parts.push({ geo: cone(0.06, 0.55, 6), color: '#c9a23a', pos: [0, 5.85, 0] })
  // bulbs round the eave, a lantern hanging in the middle, a wreath over the entrance
  const cols = ['#ff5a4a', '#ffd25a', '#5ad27a', '#5aa8ff', '#fff0d0']
  for (let k = 0; k < 16; k++) {
    const t = R8 + (k * P) / 8
    const r = k % 2 ? 3.6 : 3.88
    parts.push({ geo: ico(0.1, 0), color: cols[k % cols.length], glow: true, intensity: 2.6, pos: [Math.sin(t) * r, 3.24, Math.cos(t) * r] })
  }
  parts.push(stick([0, 3.33, 0], [0, 2.75, 0], 0.012, 0.012, '#3a3d46', 3))
  parts.push({ geo: box(0.24, 0.32, 0.24), color: '#ffcf8a', glow: true, intensity: 2.8, pos: [0, 2.58, 0] })
  parts.push({ geo: torus(0.3, 0.09, 6, 14), color: '#2f5a3a', pos: [0, 2.72, 2.9] })
  parts.push({ geo: sph(0.07, 6, 4), color: '#c8213a', pos: [0, 2.45, 2.98] })
  // a bass drum, music stands and two benches for the band
  inner.push({ geo: cyl(0.36, 0.36, 0.32, 14).rotateX(P / 2), color: '#c8382c', pos: [0.9, 0.82, -0.9] })
  for (const dz of [-0.16, 0.16]) inner.push({ geo: torus(0.36, 0.03, 4, 14), color: '#f2efe6', pos: [0.9, 0.82, -0.9 + dz] })
  for (const [x, z] of [[-0.9, -0.2], [0.2, 0.5], [-0.2, -1.4]]) {
    inner.push(stick([x, 0.42, z], [x, 1.25, z], 0.015, 0.015, '#2b2b30', 3))
    inner.push(B(0.45, 0.32, 0.03, '#2b2b30', [x, 1.32, z + 0.04], [-0.4, 0, 0]))
  }
  for (const f of [P * 0.82, P * 1.18]) {
    const bx = Math.sin(f) * 2.3, bz = Math.cos(f) * 2.3
    inner.push(B(1.6, 0.06, 0.4, wood, [bx, 0.86, bz], [0, f, 0]))
    for (const s of [-0.65, 0.65]) inner.push(B(0.06, 0.44, 0.34, wood, [bx + Math.cos(f) * s, 0.62, bz - Math.sin(f) * s], [0, f, 0]))
  }
  // snow drifted against the base
  for (const t of [0.6, 2.0, 2.9, 3.9, 5.1]) parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [Math.sin(t) * 3.4, -0.06, Math.cos(t) * 3.4], rot: [0, t, 0], scale: [1.3, 0.38, 0.7] })
  return { shell: buildProp(parts), inner: buildProp(inner) }
}

/** The toboggan slide (front +Z): a lookout tower with a roof and a pennant, stairs, an icy chute on trestles. */
function makeSlide() {
  const parts: Part[] = []
  const wood = '#a87850', dark = '#6e4e36', bed = '#dff0f7', PH = SLIDE.ph
  const top = PH + 1.25
  for (const sx of [-1.2, 1.2]) for (const sz of [-1.2, 1.2]) parts.push(B(0.18, top, 0.18, dark, [sx, top / 2, sz]))
  // X bracing on the back and both sides, a beam across the front
  const brace = (a: V3, b: V3) => parts.push(stick(a, b, 0.05, 0.05, wood, 4))
  for (const [y0, y1] of [[0.25, 2.05], [2.05, PH - 0.15]]) {
    brace([-1.2, y0, -1.2], [1.2, y1, -1.2])
    brace([1.2, y0, -1.2], [-1.2, y1, -1.2])
    for (const sx of [-1.2, 1.2]) {
      brace([sx, y0, -1.2], [sx, y1, 1.2])
      brace([sx, y0, 1.2], [sx, y1, -1.2])
    }
  }
  parts.push(B(2.5, 0.14, 0.14, wood, [0, 2.05, 1.2]))
  parts.push(B(2.7, 0.16, 2.7, wood, [0, PH, 0]))
  // railings: back, right, the left beside the stair gap, the front either side of the chute
  const rail = (x: number, z: number, lx: number, lz: number) => {
    parts.push(B(lx, 0.08, lz, wood, [x, PH + 1.0, z]))
    parts.push(B(lx, 0.06, lz, wood, [x, PH + 0.5, z]))
  }
  rail(0, -1.25, 2.6, 0.08)
  rail(1.25, 0, 0.08, 2.6)
  rail(-1.25, 0.5, 0.08, 1.6)
  rail(-0.88, 1.25, 0.8, 0.08)
  rail(0.88, 1.25, 0.8, 0.08)
  // a little pyramid roof, a pennant on a pole
  parts.push({ geo: cone(2.15, 1.1, 4).rotateY(P / 4), color: '#b3443a', pos: [0, top + 0.55, 0] })
  parts.push(stick([0, top + 1.0, 0], [0, top + 2.4, 0], 0.03, 0.025, '#2b2b30', 4))
  parts.push({ geo: cone(0.2, 0.85, 3), color: '#e8b13a', pos: [0.44, top + 2.15, 0], rot: [0, 0, -P / 2], scale: [1, 1, 0.18] })
  // the chute: an icy bed between side boards, from the deck down to the snow, then the run-out
  const z0 = 1.3, z1 = 11.2, y0 = PH + 0.08, y1 = 0.12
  const sl = Math.atan2(y0 - y1, z1 - z0), len = Math.hypot(z1 - z0, y0 - y1)
  const cz = (z0 + z1) / 2, cy = (y0 + y1) / 2
  parts.push(B(0.9, 0.06, len, bed, [0, cy, cz], [sl, 0, 0]))
  for (const sx of [-0.48, 0.48]) parts.push(B(0.06, 0.34, len, wood, [sx, cy + 0.15 * Math.cos(sl), cz + 0.15 * Math.sin(sl)], [sl, 0, 0]))
  parts.push(B(0.9, 0.06, 2.8, bed, [0, 0.1, 12.6]))
  for (const sx of [-0.48, 0.48]) parts.push(B(0.06, 0.3, 2.8, wood, [sx, 0.24, 12.6]))
  parts.push(B(0.9, 0.06, 0.7, bed, [0, 0.2, 14.3], [-0.35, 0, 0]))
  // trestles under the chute
  for (const z of [3.0, 5.2, 7.4, 9.6]) {
    const yb = y0 - (z - z0) * Math.tan(sl) - 0.06
    for (const sx of [-0.42, 0.42]) parts.push(B(0.12, yb, 0.12, dark, [sx, yb / 2, z]))
    parts.push(B(1.0, 0.1, 0.12, dark, [0, yb - 0.05, z]))
    if (yb > 1.2) parts.push(stick([-0.42, 0.2, z], [0.42, yb - 0.15, z], 0.035, 0.035, wood, 4))
  }
  // stairs up the left side, with a landing and a handrail
  parts.push(B(0.95, 0.12, 0.95, wood, [-1.75, PH, -0.85]))
  for (let i = 0; i < 13; i++) parts.push(B(0.85, 0.05, 0.3, wood, [-1.75, PH - 0.3 * (i + 1), -0.4 + 0.33 * i]))
  for (const sx of [-1.3, -2.2]) parts.push(stick([sx, PH, -0.45], [sx, 0, 3.9], 0.05, 0.05, dark, 4))
  parts.push(stick([-2.2, PH + 0.95, -1.3], [-2.2, PH + 0.95, -0.45], 0.03, 0.03, wood, 4))
  parts.push(stick([-2.2, PH + 0.95, -0.45], [-2.2, 0.95, 3.9], 0.03, 0.03, wood, 4))
  for (const [z, y] of [[-1.3, PH], [-0.45, PH], [3.9, 0]]) parts.push(stick([-2.2, y, z], [-2.2, y + 0.95, z], 0.035, 0.035, dark, 4))
  // the snow berm at the end of the run, sleds waiting, drifts round the tower
  parts.push({ geo: dome(1, 12, 5), color: C.snow, pos: [0, -0.1, 15.5], scale: [2.0, 0.8, 1.2] })
  for (const [x, z, a, col] of [[1.6, 13.4, 0.5, '#c8382c'], [-1.5, 12.8, -0.3, '#3b6fc4'], [0.4, -0.2, 0.2, '#2f8a4a']] as const) {
    const y = z < 1 ? PH + 0.1 : 0.1
    parts.push({ geo: box(0.5, 0.06, 1.1), color: col, pos: [x, y + 0.08, z], rot: [0, a, 0] })
    parts.push({ geo: box(0.5, 0.06, 0.3), color: col, pos: [x + Math.sin(a) * 0.62, y + 0.18, z + Math.cos(a) * 0.62], rot: [-0.7, a, 0] })
  }
  for (const [x, z, s] of [[1.6, -1.4, 1.2], [-1.0, -1.8, 0.9], [1.9, 1.0, 0.8]]) parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [x, -0.06, z], scale: [s, s * 0.45, s * 0.8] })
  return buildProp(parts)
}

/** A hot-cocoa cart (front +Z): red cart on wheels, striped umbrella with bulbs, a steaming pot and mugs. */
function makeCocoa() {
  const parts: Part[] = []
  const red = '#b8322a', cream = '#f3e6cc', wood = '#a87850', dark = '#2b2b30'
  parts.push(B(2.0, 0.95, 1.0, red, [0, 0.85, 0]))
  parts.push(B(2.04, 0.1, 1.04, cream, [0, 0.43, 0]))
  parts.push(B(2.04, 0.08, 1.04, cream, [0, 1.2, 0]))
  parts.push(B(2.2, 0.06, 1.2, wood, [0, 1.35, 0.05]))
  for (const sx of [-1, 1]) {
    parts.push({ geo: torus(0.4, 0.05, 4, 16).rotateY(P / 2), color: dark, pos: [sx * 1.06, 0.42, 0] })
    parts.push({ geo: cyl(0.07, 0.07, 0.14, 8).rotateZ(P / 2), color: dark, pos: [sx * 1.06, 0.42, 0] })
    for (let k = 0; k < 4; k++) parts.push({ geo: box(0.03, 0.78, 0.03), color: '#5a5e66', pos: [sx * 1.06, 0.42, 0], rot: [(k * P) / 4, 0, 0] })
  }
  for (const z of [-0.4, 0.4]) parts.push(B(0.08, 0.4, 0.08, dark, [0, 0.2, z]))
  parts.push(B(1.6, 0.05, 0.05, dark, [0, 1.15, -0.85]))
  for (const sx of [-0.8, 0.8]) parts.push(stick([sx, 1.0, -0.5], [sx, 1.15, -0.85], 0.025, 0.025, dark, 4))
  // umbrella: eight red and cream wedges on a pole, bulbs round the rim
  parts.push(stick([0, 1.38, -0.1], [0, 3.15, -0.1], 0.03, 0.03, '#d8d8d0', 4))
  for (let k = 0; k < 8; k++) parts.push({ geo: new THREE.ConeGeometry(1.45, 0.5, 2, 1, false, (k * P) / 4, P / 4), color: k % 2 ? cream : red, pos: [0, 2.85, -0.1] })
  const cols = ['#ff5a4a', '#ffd25a', '#5ad27a', '#5aa8ff']
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * P * 2 + P / 8
    parts.push({ geo: ico(0.07, 0), color: cols[k % 4], glow: true, intensity: 2.6, pos: [Math.sin(t) * 1.38, 2.55, -0.1 + Math.cos(t) * 1.38] })
  }
  // a pot, mugs, a jar of marshmallows, the sign board (lettering is a Text)
  parts.push({ geo: cyl(0.2, 0.22, 0.34, 10), color: '#a8adb5', pos: [-0.55, 1.55, -0.1] })
  parts.push({ geo: cyl(0.21, 0.21, 0.04, 10), color: '#8a8f98', pos: [-0.55, 1.74, -0.1] })
  for (let k = 0; k < 5; k++) parts.push({ geo: cyl(0.055, 0.05, 0.11, 8), color: ['#c8213a', '#f2efe6', '#2f5a3a', '#3b6fc4', '#d1a23c'][k], pos: [0.15 + k * 0.17, 1.44, 0.3] })
  parts.push({ geo: cyl(0.1, 0.1, 0.22, 8), color: '#f6f1e6', pos: [0.75, 1.49, -0.3] })
  for (const sx of [-0.75, 0.75]) parts.push(stick([sx, 1.38, 0.42], [sx, 2.32, 0.42], 0.025, 0.025, dark, 4))
  parts.push(B(1.6, 0.36, 0.05, cream, [0, 2.15, 0.42]))
  parts.push(B(1.66, 0.04, 0.07, red, [0, 1.95, 0.42]))
  parts.push(B(1.66, 0.04, 0.07, red, [0, 2.35, 0.42]))
  // two stools in front, a drift behind
  for (const sx of [-0.6, 0.6]) {
    parts.push({ geo: cyl(0.18, 0.18, 0.06, 8), color: wood, pos: [sx, 0.62, 1.05] })
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * P * 2
      parts.push(stick([sx + Math.cos(a) * 0.15, 0, 1.05 + Math.sin(a) * 0.15], [sx + Math.cos(a) * 0.08, 0.6, 1.05 + Math.sin(a) * 0.08], 0.02, 0.02, dark, 4))
    }
  }
  parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [0.3, -0.06, -1.3], scale: [1.4, 0.45, 0.7] })
  return buildProp(parts)
}

/** A kids' snow fort (open at +Z): crenellated walls of snow blocks, a pennant, two pyramids of snowballs. */
function makeFort() {
  const parts: Part[] = []
  const R = rand(131)
  const block = (x: number, y: number, z: number, ry: number) =>
    parts.push({ geo: box(0.62, 0.42, 0.46), color: R.pick(['#f4f8fb', '#eaf2f7', '#e1ecf3']), pos: [x + R.range(-0.03, 0.03), y, z], rot: [0, ry + R.range(-0.06, 0.06), R.range(-0.03, 0.03)] })
  for (let c = 0; c < 3; c++) {
    const y = 0.19 + c * 0.42
    const off = c % 2 ? 0.31 : 0
    for (let i = 0; i < 6; i++) {
      if (c === 2 && i % 2) continue
      const x = -1.55 + i * 0.62 + off
      if (x > 1.75) continue
      block(x, y, -1.8, 0)
    }
    for (const sx of [-1, 1])
      for (let i = 0; i < 4; i++) {
        if (c === 2 && i % 2 === 0) continue
        const z = -1.3 + i * 0.62 + off
        if (z > 0.75) continue
        block(sx * 1.92, y, z, P / 2)
      }
  }
  parts.push(stick([1.92, 1.1, -1.8], [1.92, 2.9, -1.8], 0.03, 0.025, '#7a5236', 4))
  parts.push({ geo: cone(0.18, 0.62, 3), color: '#3b6fc4', pos: [2.24, 2.68, -1.8], rot: [0, 0, -P / 2], scale: [1, 1, 0.18] })
  for (const [px, pz] of [[-0.8, -0.9], [0.8, 0.1]]) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) parts.push({ geo: sph(0.12, 8, 6), color: '#f7fbfd', pos: [px + (i - 1) * 0.24, 0.11, pz + (j - 1) * 0.24] })
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) parts.push({ geo: sph(0.12, 8, 6), color: '#f7fbfd', pos: [px + (i - 0.5) * 0.24, 0.3, pz + (j - 0.5) * 0.24] })
    parts.push({ geo: sph(0.12, 8, 6), color: '#f7fbfd', pos: [px, 0.49, pz] })
  }
  parts.push(stick([-1.5, 0.05, 0.6], [-1.25, 1.2, 0.2], 0.022, 0.022, '#c9a07a', 4))
  parts.push({ geo: box(0.34, 0.03, 0.4), color: '#3b6fc4', pos: [-1.55, 0.2, 0.7], rot: [-1.2, 0.3, 0] })
  for (const [x, z, s] of [[0, -2.5, 1.9], [-2.6, -0.6, 1.1], [2.6, -0.9, 1.2]]) parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [x, -0.08, z], scale: [s, 0.5, s * 0.55], rot: [0, x === 0 ? 0 : P / 2, 0] })
  return buildProp(parts)
}

/** Two ice sculptures on ice plinths flanking the way onto the rink: a swan and a big snowflake. */
function makeSculptures() {
  const parts: Part[] = []
  const ice = ['#bfe6f3', '#d4f1fa', '#a8dbec', '#e2f7fd']
  {
    const { x, z } = SWAN
    parts.push(B(1.5, 0.9, 1.0, ice[2], [x, 0.43, z]))
    parts.push(B(1.6, 0.08, 1.1, ice[3], [x, 0.9, z]))
    parts.push({ geo: sph(0.5, 12, 8), color: ice[0], pos: [x, 1.34, z], scale: [1.45, 0.72, 0.82] })
    parts.push({ geo: cone(0.24, 0.55, 6), color: ice[1], pos: [x - 0.78, 1.55, z], rot: [0, 0, 1.0] })
    for (const s of [-1, 1]) parts.push({ geo: sph(0.5, 10, 6), color: ice[3], pos: [x - 0.08, 1.6, z + s * 0.34], scale: [1.15, 0.42, 0.26], rot: [s * 0.45, 0, 0.3] })
    const neck: V3[] = [[x + 0.5, 1.42, z], [x + 0.74, 1.88, z], [x + 0.62, 2.3, z], [x + 0.78, 2.62, z]]
    for (let i = 0; i < 3; i++) parts.push(stick(neck[i], neck[i + 1], 0.12 - i * 0.015, 0.105 - i * 0.015, ice[1], 8, false))
    parts.push({ geo: sph(0.14, 10, 8), color: ice[1], pos: [x + 0.84, 2.66, z] })
    parts.push({ geo: cone(0.06, 0.26, 6), color: ice[2], pos: [x + 1.02, 2.62, z], rot: [0, 0, -P / 2 - 0.2] })
  }
  {
    const { x, z } = FLAKE
    parts.push(B(1.1, 0.8, 0.7, ice[2], [x, 0.38, z]))
    parts.push(B(1.2, 0.08, 0.8, ice[3], [x, 0.8, z]))
    const cy = 1.98
    parts.push({ geo: cyl(0.26, 0.26, 0.16, 6).rotateX(P / 2), color: ice[1], pos: [x, cy, z] })
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * P * 2
      const ux = Math.sin(a), uy = Math.cos(a)
      parts.push({ geo: box(0.13, 1.0, 0.12), color: ice[0], pos: [x + ux * 0.58, cy + uy * 0.58, z], rot: [0, 0, -a] })
      parts.push({ geo: ico(0.11, 0), color: ice[3], pos: [x + ux * 1.1, cy + uy * 1.1, z] })
      for (const [t, bl] of [[0.45, 0.36], [0.75, 0.24]])
        for (const s of [-1, 1]) {
          const b = a + (s * P) / 4
          parts.push({ geo: box(0.08, bl, 0.08), color: ice[3], pos: [x + ux * t + Math.sin(b) * bl * 0.5, cy + uy * t + Math.cos(b) * bl * 0.5, z], rot: [0, 0, -b] })
        }
    }
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// round the rink (POI-local coordinates)

const BENCH_ANGLES = [-2, -30, -70, -90, -120, -150, 30, 60, 120, 150]
const POLE_ANGLES = [9, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345]
const POLE_R = 25.8, BENCH_R = 27.6

function makeBenches() {
  const parts: Part[] = []
  for (const deg of BENCH_ANGLES) {
    const [x, z] = iceAt(deg, BENCH_R)
    const o = { x, z, yaw: Math.atan2(ICE.x - x, ICE.z - z) }
    const q: V3 = [0, o.yaw, 0]
    parts.push({ geo: box(0.08, 0.46, 0.44), color: '#7a5236', pos: rot3(o, -0.85, 0.23, 0), rot: q })
    parts.push({ geo: box(0.08, 0.46, 0.44), color: '#7a5236', pos: rot3(o, 0.85, 0.23, 0), rot: q })
    parts.push({ geo: box(1.9, 0.06, 0.2), color: '#c9a07a', pos: rot3(o, 0, 0.48, 0.11), rot: q })
    parts.push({ geo: box(1.9, 0.06, 0.2), color: '#c9a07a', pos: rot3(o, 0, 0.48, -0.11), rot: q })
    parts.push({ geo: box(1.9, 0.24, 0.05), color: '#c9a07a', pos: rot3(o, 0, 0.84, -0.25), rot: [-0.12, o.yaw, 0] })
    for (const lx of [-0.85, 0.85]) parts.push({ geo: box(0.07, 0.52, 0.07), color: '#7a5236', pos: rot3(o, lx, 0.72, -0.22), rot: q })
  }
  // someone's skates on one bench, a thermos on another
  {
    const [x, z] = iceAt(30, BENCH_R)
    parts.push({ geo: box(0.1, 0.22, 0.24), color: '#f4efe4', pos: [x - 0.3, 0.62, z] })
    parts.push({ geo: box(0.1, 0.22, 0.24), color: '#f4efe4', pos: [x - 0.12, 0.62, z + 0.05] })
    const [x2, z2] = iceAt(-90, BENCH_R)
    parts.push({ geo: cyl(0.07, 0.07, 0.3, 8), color: '#c8213a', pos: [x2 + 0.4, 0.66, z2] })
  }
  return buildProp(parts)
}

/** String lights: iron poles round the rink with sagging strings of coloured bulbs between them. */
function makeLights() {
  const parts: Part[] = []
  const tops: V3[] = POLE_ANGLES.map((deg) => {
    const [x, z] = iceAt(deg, POLE_R)
    parts.push({ geo: cyl(0.06, 0.09, 3.7, 6), color: '#2b2d34', pos: [x, 1.85, z] })
    parts.push({ geo: cone(0.16, 0.24, 6), color: '#2b2d34', pos: [x, 0.12, z] })
    parts.push({ geo: sph(0.09, 6, 4), color: '#c9a23a', pos: [x, 3.75, z] })
    return [x, 3.6, z]
  })
  const cols = ['#ff5a4a', '#ffd25a', '#5ad27a', '#5aa8ff', '#fff0d0']
  let n = 0
  for (let k = 0; k < tops.length; k++) {
    const a = tops[k], b = tops[(k + 1) % tops.length]
    const mid = (POLE_ANGLES[k] + POLE_ANGLES[(k + 1) % tops.length] + (k === tops.length - 1 ? 360 : 0)) / 2
    if (mid > 80 && mid < 100) continue // nothing strung across the way in
    const len = Math.hypot(b[0] - a[0], b[2] - a[2])
    const steps = Math.round(len / 0.8)
    const sag = 0.5 + len * 0.02
    let prev: V3 = a
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] - Math.sin(t * P) * sag, a[2] + (b[2] - a[2]) * t]
      parts.push(stick(prev, p, 0.01, 0.01, '#2b2d34', 3))
      if (i < steps) parts.push({ geo: ico(0.1, 0), color: cols[n++ % cols.length], glow: true, intensity: 2.8, pos: [p[0], p[1] - 0.1, p[2]] })
      prev = p
    }
  }
  // the fishing lanterns' glowing cores (lake feature)
  if (LAKE_FISHING)
    for (const st of POI_STATIONS) {
      const [lx, lz] = st.lantern
      const dx = st.hole[0] - lx
      const dz = st.hole[1] - lz
      const dl = Math.hypot(dx, dz) || 1
      parts.push({ geo: ico(0.055, 0), color: '#ffc76a', glow: true, intensity: 2.6, pos: [lx + (dx / dl) * 0.32, ICE.y + 1.6, lz + (dz / dl) * 0.32] })
    }
  return buildProp(parts)
}

/** Snowbanks round the ice (gaps at the entrance, the hut, the pier), big plough piles, shovels. */
function makeSnowbanks() {
  const parts: Part[] = []
  const R = rand(83)
  const gaps: [number, number][] = [[70, 110], [166, 200], [-200, -160], [8, 26]]
  for (let deg = -180; deg < 180; deg += 6.5) {
    if (gaps.some(([a, b]) => deg > a && deg < b)) continue
    if (deg > -42 && deg < 8) continue // the reedy shore by the pier and the fishing corner
    const [x, z] = iceAt(deg + R.range(-1, 1), ICE.r + 1.3)
    parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [x, -0.08, z], rot: [0, -deg * (P / 180) + P / 2, 0], scale: [R.range(1.6, 2.1), R.range(0.5, 0.8), R.range(0.8, 1.1)] })
  }
  for (const p of PILES) {
    const [x, z] = pileAt(p)
    const s = p[2]
    parts.push({ geo: dome(1, 12, 5), color: C.snow, pos: [x, -0.15, z], scale: [s * 1.2, s * 0.75, s] })
    parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [x + 0.8, -0.1, z + 0.6], scale: [s * 0.6, s * 0.5, s * 0.6] })
  }
  // shovels stuck in two of the piles
  for (const [p, a] of [[PILES[0], 0.3], [PILES[1], -0.4]] as const) {
    const [x, z] = pileAt(p)
    const [sx, sz] = [x - 0.9, z + 0.9]
    parts.push(stick([sx, 0.6, sz], [sx + 0.2, 1.9, sz + 0.1], 0.025, 0.025, '#c9a07a', 4))
    parts.push({ geo: box(0.36, 0.42, 0.03), color: '#c8382c', pos: [sx - 0.03, 0.55, sz - 0.02], rot: [0.1, a, 0.15] })
  }
  return buildProp(parts)
}

/** The hockey corner: two goals facing each other, sticks, a puck, cones, a lost mitten. */
function makeHockey() {
  const parts: Part[] = []
  for (const [gx, dir] of [[-14.2, 1], [2.2, -1]] as const) {
    const back = gx - dir * 0.8
    for (const sz of [-0.9, 0.9]) {
      parts.push(B(0.07, 1.2, 0.07, '#d03a2e', [gx, ICE.y + 0.6, -1 + sz]))
      parts.push(stick([gx, ICE.y + 1.2, -1 + sz], [back, ICE.y + 0.05, -1 + sz], 0.035, 0.035, '#d03a2e', 4))
      for (const f of [0, P]) parts.push({ geo: new THREE.PlaneGeometry(0.8, 1.1), color: '#f4f4f0', pos: [(gx + back) / 2, ICE.y + 0.55, -1 + sz], rot: [0, f, 0] })
    }
    parts.push(B(0.07, 0.07, 1.87, '#d03a2e', [gx, ICE.y + 1.2, -1]))
    parts.push(B(0.07, 0.07, 1.87, '#d03a2e', [back, ICE.y + 0.04, -1]))
    for (const f of [0, P]) parts.push({ geo: new THREE.PlaneGeometry(1.8, 1.45), color: '#f4f4f0', pos: [(gx + back) / 2, ICE.y + 0.6, -1], rot: [0, P / 2 + f, dir * 0.56] })
  }
  const R = rand(91)
  for (let k = 0; k < 4; k++) {
    const x = -11 + k * 3.2 + R.range(-0.5, 0.5), z = R.range(-4, 2.5), a = R.r() * P * 2
    parts.push({ geo: box(0.05, 0.03, 1.45), color: k % 2 ? '#c99a5a' : '#2b2b30', pos: [x, ICE.y + 0.03, z], rot: [0, a, 0] })
    parts.push({ geo: box(0.07, 0.03, 0.32), color: '#2b2b30', pos: [x + Math.sin(a) * 0.72 + Math.cos(a) * 0.13, ICE.y + 0.03, z + Math.cos(a) * 0.72 - Math.sin(a) * 0.13], rot: [0, a + P / 2, 0] })
  }
  parts.push({ geo: cyl(0.075, 0.075, 0.05, 10), color: '#1a1a1e', pos: [-5.5, ICE.y + 0.03, -0.4] })
  for (const [x, z] of [[-8, 9], [-3, 11], [2, 9.5], [-5.5, 6.5], [6, 12], [-10, 12.5]]) {
    parts.push({ geo: cone(0.16, 0.45, 10), color: '#e8742a', pos: [x, ICE.y + 0.25, z] })
    parts.push({ geo: box(0.34, 0.04, 0.34), color: '#e8742a', pos: [x, ICE.y + 0.02, z] })
  }
  parts.push({ geo: box(0.16, 0.05, 0.24), color: '#c8213a', pos: [9.5, ICE.y + 0.03, 3.2], rot: [0, 0.7, 0] })
  parts.push({ geo: box(0.07, 0.05, 0.1), color: '#c8213a', pos: [9.62, ICE.y + 0.03, 3.05], rot: [0, 1.2, 0] })
  return buildProp(parts)
}

/** The ice-fishing corner: hole, stool, bucket, rod on a stand, tackle box, windbreak, tip-ups, a rope fence. */
function makeFishing() {
  const y = ICE.y
  const parts: Part[] = []
  const F = (dx: number, dz: number): [number, number] => [FISH.x + dx, FISH.z + dz]
  // slush ring and cut chunks round the hole
  parts.push({ geo: torus(0.6, 0.1, 4, 16).rotateX(P / 2), color: '#eef6fa', pos: [FISH.x, y + 0.02, FISH.z], scale: [1, 0.45, 1] })
  ;[0.3, 1.2, 3.3, 4.2, 5.2].forEach((a, i) => {
    const [x, z] = F(Math.cos(a) * 0.95, Math.sin(a) * 0.95)
    parts.push({ geo: box(0.2, 0.12, 0.16), color: '#d6f0f8', pos: [x, y + 0.06, z], rot: [0, a, 0.2 * (i % 2)] })
  })
  // stool (east of the hole), the bucket (west, beside the gift's spot), the rod on a forked stick
  {
    const [sx, sz] = F(1.0, 0.35)
    parts.push({ geo: cyl(0.22, 0.22, 0.06, 10), color: '#c9a07a', pos: [sx, y + 0.45, sz] })
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * P * 2
      parts.push(stick([sx + Math.cos(a) * 0.15, y, sz + Math.sin(a) * 0.15], [sx + Math.cos(a) * 0.08, y + 0.43, sz + Math.sin(a) * 0.08], 0.025, 0.022, '#7a5236', 4))
    }
    const [bx, bz] = F(-2.0, 0.95)
    parts.push({ geo: cyl(0.2, 0.16, 0.36, 12), color: '#5a6a7a', pos: [bx, y + 0.18, bz] })
    parts.push({ geo: disc(0.18, 10), color: '#3f7f96', pos: [bx, y + 0.35, bz] })
    parts.push({ geo: torus(0.19, 0.01, 3, 10, P), color: '#3a3d46', pos: [bx, y + 0.36, bz], rot: [0, 0.4, 0] })
    parts.push({ geo: cone(0.07, 0.14, 3), color: '#9aa6b2', pos: [bx + 0.05, y + 0.44, bz], scale: [1, 1, 0.3], rot: [0, 0, 0.4] })
    const [rx, rz] = F(0.75, -0.4)
    parts.push(stick([rx, y, rz], [rx, y + 0.6, rz], 0.03, 0.025, '#7a5236', 4))
    // with the lake feature on, the rods are its own (resting here, or in a fisher's hands)
    if (!LAKE_FISHING) {
      parts.push(stick([rx + 0.6, y + 0.12, rz - 0.15], [FISH.x - 0.1, y + 1.05, FISH.z + 0.05], 0.03, 0.012, '#2b2b30', 4))
      parts.push(stick([FISH.x - 0.1, y + 1.05, FISH.z + 0.05], [FISH.x - 0.08, y - 0.2, FISH.z + 0.03], 0.004, 0.004, '#e8e8e8', 3))
    }
    const [tx, tz] = F(1.25, -0.6)
    parts.push({ geo: box(0.36, 0.17, 0.22), color: '#2f5a3a', pos: [tx, y + 0.085, tz], rot: [0, 0.4, 0] })
    parts.push({ geo: box(0.38, 0.04, 0.24), color: '#2f5a3a', pos: [tx, y + 0.18, tz], rot: [0, 0.4, 0] })
  }
  // a canvas windbreak on the north side
  {
    const [wx, wz] = F(0, -1.9)
    for (const dx of [-1.5, 0, 1.5]) parts.push({ geo: cyl(0.05, 0.05, 1.5, 6), color: '#7a5236', pos: [wx + dx, y + 0.75, wz] })
    parts.push(B(3.0, 1.1, 0.04, '#b3203a', [wx, y + 0.8, wz]))
    parts.push({ geo: dome(1, 10, 4), color: C.snow, pos: [wx, y - 0.05, wz - 0.35], scale: [1.8, 0.45, 0.5] })
  }
  // tip-ups over other holes, with their orange flags
  for (const [dx, dz, up] of [[3.2, 1.6, 1], [-2.4, -2.8, 0], [5.6, -2.2, 1]] as const) {
    if (opened(dx, dz)) continue
    const [x, z] = F(dx, dz)
    parts.push(B(0.7, 0.04, 0.05, '#5a4030', [x, y + 0.03, z]))
    parts.push(B(0.05, 0.04, 0.7, '#5a4030', [x, y + 0.07, z]))
    parts.push(stick([x, y + 0.08, z], [x + 0.04, y + 0.62, z + 0.06], 0.014, 0.01, '#2b2b30', 4))
    if (up) parts.push(B(0.2, 0.15, 0.012, '#ff6a1a', [x + 0.14, y + 0.6, z + 0.06]))
    else parts.push(B(0.2, 0.012, 0.15, '#ff6a1a', [x + 0.12, y + 0.1, z + 0.12]))
  }
  if (LAKE_FISHING) parts.push(...fishingStations(y))
  // a rope fence of marker poles between the skating and the fishing
  const poles: [number, number][] = [[3.5, -24.5], [4.4, -21], [5.6, -17.5], [7.4, -14.4], [10, -12], [13.2, -10.4], [16.8, -9.6]]
  poles.forEach(([x, z], i) => {
    parts.push({ geo: cyl(0.045, 0.05, 1.1, 6), color: i % 2 ? '#f2efe6' : '#c8382c', pos: [x, y + 0.55, z] })
    if (i) parts.push(stick([poles[i - 1][0], y + 1.0, poles[i - 1][1]], [x, y + 1.0, z], 0.012, 0.012, '#d9a520', 3))
  })
  return buildProp(parts)
}

/**
 * The lake feature's stations (fishing.md §4–5): slush, a bucket seat and a forked rest at the two opened holes, a
 * lantern pole with a pennant at all three, and the chalkboard by the rope fence. The lanterns' glowing cores are in
 * makeLights' glow mesh; the rods and the water are the feature's.
 */
function fishingStations(y: number): Part[] {
  const parts: Part[] = []
  for (const st of POI_STATIONS) {
    const [hx, hz] = st.hole
    if (st.bucket) {
      parts.push({ geo: torus(0.6, 0.1, 4, 16).rotateX(P / 2), color: '#eef6fa', pos: [hx, y + 0.02, hz], scale: [1, 0.45, 1] })
      ;[0.6, 1.9, 3.1, 4.4].forEach((a, i) => {
        parts.push({ geo: box(0.2, 0.12, 0.16), color: '#d6f0f8', pos: [hx + Math.cos(a) * 0.95, y + 0.06, hz + Math.sin(a) * 0.95], rot: [0, a, 0.2 * (i % 2)] })
      })
      // an upturned bucket to sit on
      const [sx, sz] = st.seat
      parts.push({ geo: cyl(0.16, 0.2, 0.38, 12), color: '#7d8a97', pos: [sx, y + 0.19, sz] })
      parts.push({ geo: torus(0.2, 0.012, 3, 12).rotateX(P / 2), color: '#5f6b77', pos: [sx, y + 0.02, sz] })
      parts.push({ geo: disc(0.16, 12), color: '#8e9aa6', pos: [sx, y + 0.381, sz] })
      // the forked rest
      const [rx, rz] = st.rest
      parts.push(stick([rx, y, rz], [rx, y + 0.5, rz], 0.03, 0.025, '#7a5236', 4))
      parts.push(stick([rx, y + 0.48, rz], [rx + 0.06, y + 0.62, rz + 0.03], 0.018, 0.014, '#7a5236', 3))
      parts.push(stick([rx, y + 0.48, rz], [rx - 0.05, y + 0.62, rz - 0.04], 0.018, 0.014, '#7a5236', 3))
    }
    // the lantern pole: birch, an iron arm over toward the hole, the lantern hanging from it, a pennant on top
    const [lx, lz] = st.lantern
    const dx = hx - lx
    const dz = hz - lz
    const dl = Math.hypot(dx, dz) || 1
    const ax = lx + (dx / dl) * 0.32
    const az = lz + (dz / dl) * 0.32
    parts.push(stick([lx, y, lz], [lx, y + 1.9, lz], 0.045, 0.035, '#e8e2d4', 5))
    parts.push(stick([lx, y + 1.82, lz], [ax, y + 1.82, az], 0.014, 0.012, '#3a3d46', 3))
    parts.push(stick([ax, y + 1.82, az], [ax, y + 1.72, az], 0.006, 0.006, '#3a3d46', 3))
    parts.push(B(0.15, 0.02, 0.15, '#2b2b30', [ax, y + 1.71, az]))
    parts.push(B(0.15, 0.02, 0.15, '#2b2b30', [ax, y + 1.5, az]))
    for (const [ox, oz] of [[0.07, 0.07], [-0.07, 0.07], [0.07, -0.07], [-0.07, -0.07]]) parts.push(B(0.012, 0.21, 0.012, '#2b2b30', [ax + ox, y + 1.605, az + oz]))
    // the pennant streams away from the hole: blue, with a cream band
    const fx = -dx / dl
    const fz = -dz / dl
    const fyaw = Math.atan2(-fz, fx)
    parts.push(B(0.3, 0.17, 0.012, '#2b4f9e', [lx + fx * 0.18, y + 1.8, lz + fz * 0.18], [0, fyaw, 0]))
    parts.push(B(0.3, 0.045, 0.016, '#f4e9d0', [lx + fx * 0.18, y + 1.8, lz + fz * 0.18], [0, fyaw, 0]))
  }
  // the chalkboard (fishing.md §5): a slate in a birch frame on two legs, facing the rink; the feature writes on it
  {
    const yaw = CHALK.yaw
    const at = (lx: number, ly: number, lz: number): V3 => {
      const [x, z] = rot(CHALK.x, CHALK.z, lx, lz, yaw)
      return [x, y + ly, z]
    }
    parts.push(B(1.2, 0.9, 0.05, '#e8e2d4', at(0, CHALK.textY, -0.01), [0, yaw, 0]))
    parts.push(B(1.1, 0.8, 0.062, '#26343a', at(0, CHALK.textY, 0), [0, yaw, 0]))
    parts.push(stick(at(-0.56, 0, 0.04), at(-0.56, CHALK.textY + 0.46, -0.01), 0.032, 0.026, '#e8e2d4', 5))
    parts.push(stick(at(0.56, 0, 0.04), at(0.56, CHALK.textY + 0.46, -0.01), 0.032, 0.026, '#e8e2d4', 5))
    parts.push(B(0.7, 0.025, 0.05, '#e8e2d4', at(0, CHALK.textY - 0.43, 0.05), [0, yaw, 0]))
  }
  return parts
}

/** A little painted shanty in the fishing corner (door +Z) with a chimney. */
function makeShanty() {
  const parts: Part[] = [
    B(2.1, 0.14, 2.6, '#776655', [0, 0.21, 0]),
    B(2.0, 1.9, 2.4, '#6b9ed6', [0, 1.23, 0]),
    { geo: prism(2.0, 0.55, 2.4), color: '#6b9ed6', pos: [0, 2.18, 0] },
    B(2.3, 0.1, 1.42, '#4a4048', [0, 2.46, 0.6], [0.43, 0, 0]),
    B(2.3, 0.1, 1.42, '#4a4048', [0, 2.46, -0.6], [-0.43, 0, 0]),
    B(0.82, 1.5, 0.06, '#463a36', [0, 1.03, 1.21]),
    { geo: cyl(0.07, 0.07, 1.25, 6), color: '#2f3036', pos: [0.62, 2.75, -0.75] },
    { geo: cone(0.15, 0.14, 6), color: '#2f3036', pos: [0.62, 3.42, -0.75] },
    { geo: box(0.03, 0.42, 0.52), color: '#ffcf8a', glow: true, intensity: 2.4, pos: [1.01, 1.45, 0.1] },
    { geo: box(0.13, 0.17, 0.13), color: C.glow, glow: true, intensity: 2.8, pos: [-0.62, 1.75, 1.32] },
  ]
  for (const sx of [-0.82, 0.82]) parts.push(B(0.14, 0.14, 2.9, '#6a5a4c', [sx, 0.07, 0]))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B(0.1, 1.9, 0.1, '#f6efe2', [sx * 1.0, 1.23, sz * 1.2]))
  return buildProp(parts)
}

/** A little pier from the east shore out over the ice, with a lantern post and a ring buoy. */
function makePier() {
  const parts: Part[] = []
  const z = 2, x0 = 28.5, x1 = 21
  const cx = (x0 + x1) / 2, len = x0 - x1
  parts.push(B(len, 0.12, 2.0, C.oldWood, [cx, 0.5, z]))
  for (let k = 0; k < 8; k++) parts.push(B(0.03, 0.012, 2.0, '#5a4c40', [x1 + 0.5 + k * 1.0, 0.565, z]))
  for (const sz of [-0.95, 0.95]) {
    parts.push(B(len, 0.16, 0.09, '#6f6254', [cx, 0.38, z + sz]))
    for (let k = 0; k < 4; k++) parts.push({ geo: cyl(0.1, 0.11, 1.1, 6), color: '#6a5e52', pos: [x1 + 0.3 + k * 2.4, 0.25 + (k === 0 ? 0.25 : 0), z + sz] })
  }
  parts.push(B(0.6, 0.18, 2.0, '#6f6254', [x0 + 0.3, 0.09, z]))
  parts.push(B(0.6, 0.36, 2.0, '#6f6254', [x0 - 0.2, 0.18, z]))
  parts.push({ geo: cyl(0.06, 0.08, 2.6, 6), color: '#2b2d34', pos: [x1 + 0.3, 1.85, z + 0.85] })
  parts.push(B(0.05, 0.05, 0.5, '#2b2d34', [x1 + 0.3, 3.1, z + 0.65]))
  parts.push({ geo: box(0.18, 0.26, 0.18), color: C.glow, glow: true, intensity: 2.7, pos: [x1 + 0.3, 2.85, z + 0.45] })
  parts.push({ geo: cone(0.15, 0.14, 4), color: '#2b2b30', pos: [x1 + 0.3, 3.05, z + 0.45], rot: [0, P / 4, 0] })
  parts.push({ geo: torus(0.3, 0.06, 4, 10), color: '#d43a2c', pos: [x1 + 2.4, 0.95, z - 1.0] })
  parts.push(B(0.6, 0.4, 0.5, '#8a5a3a', [x1 + 1.2, 0.76, z - 0.4], [0, 0.3, 0]))
  return buildProp(parts)
}

/** The bonfire: a stone ring with crossed logs and embers (the flames are their own flickering mesh), log benches. */
function makeBonfire() {
  const parts: Part[] = []
  const { x, z } = BONFIRE
  const R = rand(97)
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * P * 2
    parts.push({ geo: ico(0.22 + R.range(0, 0.08), 0), color: R.pick(['#8f8b88', '#a39d96', '#7f8592']), pos: [x + Math.cos(a) * 0.85, 0.08, z + Math.sin(a) * 0.85], scale: [1.2, 0.7, 1] })
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * P + 0.3
    parts.push(stick([x - Math.cos(a) * 0.6, 0.06, z - Math.sin(a) * 0.6], [x + Math.cos(a) * 0.6, 0.3, z + Math.sin(a) * 0.6], 0.08, 0.07, '#5a4232', 5))
  }
  parts.push({ geo: ico(0.3, 0), color: '#ff6a1a', glow: true, intensity: 3.0, pos: [x, 0.12, z], scale: [1.4, 0.4, 1.4] })
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * P * 2 + 0.5
    const lx = x + Math.cos(a) * 2.4, lz = z + Math.sin(a) * 2.4
    const t = a + P / 2
    parts.push(stick([lx - Math.cos(t) * 0.9, 0.24, lz - Math.sin(t) * 0.9], [lx + Math.cos(t) * 0.9, 0.24, lz + Math.sin(t) * 0.9], 0.24, 0.22, C.birch, 8, false))
  }
  return buildProp(parts)
}

/** The fire's flames (round the origin, flickered by scaling). */
const makeFlames = () =>
  buildProp([
    { geo: cone(0.42, 0.95, 6), color: '#ff7a24', glow: true, intensity: 3.2, pos: [0, 0.5, 0] },
    { geo: cone(0.26, 0.8, 5), color: '#ffd27a', glow: true, intensity: 3.4, pos: [0.1, 0.45, 0.05] },
    { geo: cone(0.18, 0.5, 5), color: '#ffb04a', glow: true, intensity: 3.2, pos: [-0.2, 0.32, -0.1] },
  ]).glow!

/** Odds and ends: the snowman, kids' sleds by the booth, lantern posts either side of the way in. */
function makeDecor() {
  const parts: Part[] = []
  const sx = -5.5, sz = 27
  parts.push({ geo: sph(0.56, 14, 10), color: C.snow, pos: [sx, 0.5, sz] })
  parts.push({ geo: sph(0.41, 14, 10), color: C.snow, pos: [sx, 1.22, sz] })
  parts.push({ geo: sph(0.29, 12, 9), color: C.snow, pos: [sx, 1.78, sz] })
  parts.push({ geo: cone(0.05, 0.26, 6).rotateX(P / 2), color: '#f08a24', pos: [sx, 1.77, sz + 0.38] })
  parts.push({ geo: torus(0.27, 0.07, 4, 12).rotateX(P / 2), color: '#c8213a', pos: [sx, 1.52, sz] })
  parts.push({ geo: cyl(0.17, 0.17, 0.26, 10), color: '#222228', pos: [sx, 2.14, sz] })
  parts.push({ geo: cyl(0.27, 0.27, 0.03, 12), color: '#222228', pos: [sx, 2.02, sz] })
  for (const dx of [-0.1, 0.1]) parts.push({ geo: sph(0.03, 4, 3), color: '#222228', pos: [sx + dx, 1.85, sz + 0.26] })
  parts.push(stick([sx - 0.35, 1.25, sz], [sx - 0.9, 1.6, sz + 0.1], 0.025, 0.012, '#5e4c48', 4))
  parts.push(stick([sx + 0.35, 1.25, sz], [sx + 0.85, 1.65, sz - 0.1], 0.025, 0.012, '#5e4c48', 4))
  for (const [x, z, a, col] of [[-13.6, 25.5, 0.4, '#c8382c'], [-12.6, 24.6, 0.9, '#3b6fc4']] as const) {
    parts.push({ geo: box(0.55, 0.06, 1.2), color: col, pos: [x, 0.35, z], rot: [-0.9, a, 0] })
    parts.push(stick([x - 0.2, 0.1, z - 0.25], [x - 0.2, 0.6, z + 0.15], 0.02, 0.02, '#2b2b30', 3))
  }
  for (const x of [-3.4, 3.4]) {
    parts.push({ geo: cyl(0.06, 0.085, 3.0, 6), color: '#2b2d34', pos: [x, 1.5, 30] })
    parts.push({ geo: box(0.2, 0.28, 0.2), color: C.glow, glow: true, intensity: 2.7, pos: [x, 3.12, 30] })
    parts.push({ geo: cone(0.18, 0.18, 4), color: '#2b2b30', pos: [x, 3.34, 30], rot: [0, P / 4, 0] })
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// colliders (local frame)

function colliders(): Shape[] {
  const out: Shape[] = []
  const boxAt = (o: { x: number; z: number; yaw: number }, lx: number, lz: number, hx: number, hy: number, hz: number, y = hy, ry = 0) => {
    const [x, z] = rot(o.x, o.z, lx, lz, o.yaw)
    out.push({ kind: 'box', x, y, z, hx, hy, hz, ry: o.yaw + ry })
  }
  const cylAt = (o: { x: number; z: number; yaw: number }, lx: number, lz: number, r: number, hh: number, y = hh) => {
    const [x, z] = rot(o.x, o.z, lx, lz, o.yaw)
    out.push({ kind: 'cyl', x, y, z, r, hh })
  }
  const { w: W, d: D, h: H } = HUT
  boxAt(HUT, 0, -D / 2 + 0.1, W / 2, H / 2, 0.12)
  boxAt(HUT, -W / 2 + 0.1, 0, 0.12, H / 2, D / 2)
  boxAt(HUT, W / 2 - 0.1, 0, 0.12, H / 2, D / 2)
  const side = (W - 2.4) / 2
  boxAt(HUT, -(W / 2 - side / 2), D / 2 - 0.1, side / 2, H / 2, 0.12)
  boxAt(HUT, W / 2 - side / 2, D / 2 - 0.1, side / 2, H / 2, 0.12)
  boxAt(HUT, 0, 0, W / 2, 0.05, D / 2, 0.05)
  boxAt(HUT, -W / 2 - 0.5, -0.5, 0.35, 0.04, 1.5, 1.0)
  boxAt(HUT, 3.0, -2.0, 0.45, 0.5, 0.45, 0.5)
  boxAt(HUT, 3.0, -D / 2 - 0.4, 0.52, 3.3, 0.42)
  boxAt(HUT, W / 2 - 0.55, 1.2, 0.4, 0.47, 1.05, 0.47)
  boxAt(HUT, W / 2 + 0.42, -0.6, 0.32, 0.5, 1.28, 0.5)
  boxAt(BOOTH, 0, 0, 1.75, 1.4, 1.25, 1.4)
  boxAt(RACK, 0, 0, 1.05, 0.72, 0.15, 0.72)
  boxAt(RESURFACER, 0, -0.1, 0.88, 1.15, 1.75, 1.15)
  boxAt(SHANTY, 0, 0, 1.08, 1.4, 1.45, ICE.y + 1.4)
  // the lake feature's bucket seats and chalkboard
  if (LAKE_FISHING) {
    for (const st of POI_STATIONS) if (st.bucket) out.push({ kind: 'cyl', x: st.seat[0], y: ICE.y + 0.2, z: st.seat[1], r: 0.22, hh: 0.2 })
    out.push({ kind: 'box', x: CHALK.x, y: ICE.y + 0.72, z: CHALK.z, hx: 0.62, hy: 0.72, hz: 0.1, ry: CHALK.yaw })
  }
  boxAt(COCOA, 0, 0, 1.15, 0.72, 0.6, 0.72)
  // the gazebo: deck, posts, rails, step
  cylAt(GAZEBO, 0, 0, 3.35, 0.2)
  boxAt(GAZEBO, 0, 3.36, 0.95, 0.1, 0.23, 0.1)
  for (let k = 0; k < 8; k++) {
    const t = P / 8 + (k * P) / 4
    cylAt(GAZEBO, Math.sin(t) * 3.0, Math.cos(t) * 3.0, 0.12, 1.35, 1.75)
    if (k === 7) continue
    const f = ((k + 1) * P) / 4
    boxAt(GAZEBO, Math.sin(f) * 2.77, Math.cos(f) * 2.77, 1.1, 0.5, 0.06, 0.9, f)
  }
  // the toboggan slide: the tower up to its deck, rails round the deck, the landing (chute and stairs are sloped: see slopes())
  const PH = SLIDE.ph
  boxAt(SLIDE, 0, 0, 1.35, (PH + 0.08) / 2, 1.35)
  boxAt(SLIDE, 0, -1.25, 1.35, 0.5, 0.06, PH + 0.58)
  boxAt(SLIDE, 1.25, 0, 0.06, 0.5, 1.35, PH + 0.58)
  boxAt(SLIDE, -1.25, 0.5, 0.06, 0.5, 0.8, PH + 0.58)
  boxAt(SLIDE, -0.88, 1.25, 0.37, 0.5, 0.06, PH + 0.58)
  boxAt(SLIDE, 0.88, 1.25, 0.37, 0.5, 0.06, PH + 0.58)
  boxAt(SLIDE, -1.75, -0.85, 0.48, 0.06, 0.48, PH)
  // the snow fort's walls
  boxAt(FORT, 0, -1.8, 1.95, 0.64, 0.26, 0.64)
  boxAt(FORT, -1.92, -0.3, 0.26, 0.64, 1.1, 0.64)
  boxAt(FORT, 1.92, -0.3, 0.26, 0.64, 1.1, 0.64)
  // the sculptures, the windbreak and stool by the fishing hole
  out.push({ kind: 'cyl', x: SWAN.x, y: 1.4, z: SWAN.z, r: 0.8, hh: 1.4 })
  out.push({ kind: 'cyl', x: FLAKE.x, y: 1.55, z: FLAKE.z, r: 0.65, hh: 1.55 })
  out.push({ kind: 'box', x: FISH.x, y: ICE.y + 0.75, z: FISH.z - 1.9, hx: 1.55, hy: 0.75, hz: 0.08, ry: 0 })
  out.push({ kind: 'cyl', x: FISH.x + 1.0, y: ICE.y + 0.24, z: FISH.z + 0.35, r: 0.24, hh: 0.24 })
  // benches
  for (const deg of BENCH_ANGLES) {
    const [x, z] = iceAt(deg, BENCH_R)
    out.push({ kind: 'box', x, y: 0.5, z, hx: 0.98, hy: 0.5, hz: 0.3, ry: Math.atan2(ICE.x - x, ICE.z - z) })
  }
  // light poles, pier deck, the bonfire stones, the snowman, the entrance lanterns, goals
  for (const deg of POLE_ANGLES) {
    const [x, z] = iceAt(deg, POLE_R)
    out.push({ kind: 'cyl', x, y: 1.85, z, r: 0.12, hh: 1.85 })
  }
  out.push({ kind: 'box', x: 24.75, y: 0.28, z: 2, hx: 3.75, hy: 0.28, hz: 1.0, ry: 0 })
  out.push({ kind: 'cyl', x: BONFIRE.x, y: 0.3, z: BONFIRE.z, r: 1.0, hh: 0.3 })
  out.push({ kind: 'cyl', x: -5.5, y: 1.0, z: 27, r: 0.55, hh: 1.0 })
  for (const x of [-3.4, 3.4]) out.push({ kind: 'cyl', x, y: 1.5, z: 30, r: 0.12, hh: 1.5 })
  for (const gx of [-14.6, 1.8]) out.push({ kind: 'box', x: gx, y: ICE.y + 0.6, z: -1, hx: 0.45, hy: 0.6, hz: 0.95, ry: 0 })
  return out
}

/** The sloped colliders (chute, stairs): centre, half extents, quaternion. */
function slopes() {
  const PH = SLIDE.ph
  const z0 = 1.3, z1 = 11.2, y0 = PH + 0.08, y1 = 0.12
  const list: { pos: V3; half: V3; q: [number, number, number, number] }[] = []
  const add = (lx: number, cy: number, cz: number, hx: number, hz: number, pitch: number) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, SLIDE.yaw, 0, 'YXZ'))
    list.push({ pos: rot3(SLIDE, lx, cy, cz), half: [hx, 0.1, hz], q: [q.x, q.y, q.z, q.w] })
  }
  add(0, (y0 + y1) / 2 - 0.08, (z0 + z1) / 2, 0.5, Math.hypot(z1 - z0, y0 - y1) / 2, Math.atan2(y0 - y1, z1 - z0))
  add(-1.75, PH / 2 - 0.08, 1.75, 0.45, Math.hypot(4.3, PH) / 2, Math.atan2(PH, 4.3))
  return list
}

// ---------------------------------------------------------------------------------------------------------
// trees and reeds round the pad

function segDist(x: number, z: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
}

function greenery() {
  const R = rng(5311)
  const birch: Item[] = [], clump: Item[] = [], reeds: Item[] = [], cattails: Item[] = [], willow: Item[] = []
  const near = (x: number, z: number, o: { x: number; z: number }, r: number) => Math.hypot(x - o.x, z - o.z) < r
  const ok = (x: number, z: number) => {
    if (Math.abs(x) < 7.5 && z > 17) return false // the way in
    if (z > 22 && Math.abs(x - (13.9 * z) / 68) < 6.5) return false // keep the view from the path onto the rink open
    if (near(x, z, HUT, 7.5) || near(x, z, BOOTH, 4.5) || near(x, z, BONFIRE, 4.5) || near(x, z, RESURFACER, 3.5) || near(x, z, RACK, 3)) return false
    if (near(x, z, GAZEBO, 6.5) || near(x, z, COCOA, 4) || near(x, z, FORT, 4.5) || near(x, z, SLIDE, 4.8)) return false
    if (segDist(x, z, [SLIDE.x, SLIDE.z], SLIDE_END) < 3.6) return false
    if (PILES.some((p) => near(x, z, { x: pileAt(p)[0], z: pileAt(p)[1] }, 3.4))) return false
    if (SPOTS.some((s) => segDist(x, z, [s.x, s.z], [s.x, s.z + 7]) < 2.6)) return false
    return Math.hypot(x - ICE.x, z - ICE.z) > 29.5
  }
  for (let k = 0; k < 240 && birch.length + clump.length < 30; k++) {
    const a = R() * P * 2, d = 31 + R() * 12
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!ok(x, z) || [...birch, ...clump].some((b) => Math.hypot(b.x - x, b.z - z) < 4.2)) continue
    const s = 0.8 + R() * 0.45
    if (k % 4 === 0) clump.push({ x, y: -0.15, z, s, ry: R() * 6 })
    else birch.push({ x, y: -0.15, z, s, ry: R() * 6, rx: (R() - 0.5) * 0.06 })
  }
  for (let k = 0; k < 90; k++) {
    const deg = -44 + R() * 54, r = ICE.r - 0.6 + R() * 2.4
    const [x, z] = iceAt(deg, r)
    if (Math.abs(z - 2) < 1.6 && x > 20) continue // the pier
    const it = { x, y: -0.04, z, s: 0.8 + R() * 0.5, ry: R() * 6 }
    if (k % 3 === 0) cattails.push(it)
    else reeds.push(it)
  }
  for (let k = 0; k < 60 && willow.length < 16; k++) {
    const a = R() * P * 2, d = 30 + R() * 10
    const x = Math.cos(a) * d, z = Math.sin(a) * d
    if (!ok(x, z) || [...birch, ...clump].some((b) => Math.hypot(b.x - x, b.z - z) < 2.5)) continue
    willow.push({ x, y: -0.1, z, s: 0.8 + R() * 0.5, ry: R() * 6 })
  }
  return { birch, clump, reeds, cattails, willow }
}

// ---------------------------------------------------------------------------------------------------------

/** chimneys and the fire that smoke, and the cocoa pot that steams (last) */
const SMOKE: V3[] = [rot3(HUT, 3.0, 7.0, -HUT.d / 2 - 0.4), [BONFIRE.x, 1.3, BONFIRE.z], rot3(SHANTY, 0.62, ICE.y + 3.6, -0.75), rot3(COCOA, -0.55, 1.85, -0.1)]
const PUFFS = 2

export function Lake() {
  const built = useMemo(() => {
    return {
      sheet: iceSheet(),
      marks: iceMarks(),
      hut: makeHut(),
      booth: makeBooth(),
      rack: makeRack(),
      resurfacer: makeResurfacer(),
      gazebo: makeGazebo(),
      slide: makeSlide(),
      cocoa: makeCocoa(),
      fort: makeFort(),
      sculptures: makeSculptures(),
      benches: makeBenches(),
      lights: makeLights(),
      banks: makeSnowbanks(),
      hockey: makeHockey(),
      fishing: makeFishing(),
      shanty: makeShanty(),
      pier: makePier(),
      bonfire: makeBonfire(),
      flames: makeFlames(),
      decor: makeDecor(),
      shapes: colliders(),
      slopes: slopes(),
      green: greenery(),
      birchProp: makeBirch(3),
      clumpProp: makeBirchClump(5),
      reedProp: makeReeds(11),
      cattailProp: makeCattails(13),
      willowProp: makeWillow(7),
      puffGeo: new THREE.IcosahedronGeometry(1, 2),
    }
  }, [])
  // the rail corridor (build-lake change 11): the trees of the outer ring that reach within 6 m of the line go
  const green = useMemo(() => {
    const [cx, cz] = clockPos(1)
    const M = new THREE.Matrix4().makeRotationY(faceTreeYaw(1)).setPosition(cx, 0, cz)
    const g = built.green
    return { ...g, birch: keepClearItems(g.birch, built.birchProp, M), clump: keepClearItems(g.clump, built.clumpProp, M), willow: keepClearItems(g.willow, built.willowProp, M) }
  }, [built])
  const light = useRef<THREE.PointLight>(null)
  const puffs = useRef<THREE.InstancedMesh>(null)
  const flame = useRef<THREE.Mesh>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (light.current) light.current.intensity = 16 + Math.sin(t * 7.3) * 0.8 + Math.sin(t * 13.1) * 0.6
    if (flame.current) {
      const f = 1 + Math.sin(t * 9.1) * 0.1 + Math.sin(t * 15.7) * 0.07
      flame.current.scale.set(1 + Math.sin(t * 11.3) * 0.05, f, 1 + Math.cos(t * 10.1) * 0.05)
      flame.current.rotation.y = Math.sin(t * 2.3) * 0.3
    }
    const m = puffs.current
    if (!m) return
    for (let j = 0; j < SMOKE.length; j++)
      for (let p = 0; p < PUFFS; p++) {
        const steam = j === SMOKE.length - 1
        const ph = (t * 0.19 + p / PUFFS + j * 0.31) % 1
        const s = (steam ? 0.35 : 1) * (0.4 + ph * 1.1) * (1 - THREE.MathUtils.smoothstep(ph, 0.7, 1))
        o.position.set(SMOKE[j][0] + ph * (steam ? 0.6 : 2.4) + Math.sin(t * 0.7 + p) * 0.15, SMOKE[j][1] + 0.2 + ph * (steam ? 1.4 : 4.2), SMOKE[j][2] + ph * (steam ? 0.3 : 1.1))
        o.scale.set(s, s * 0.7, s)
        o.rotation.y = t * 0.1 + j
        o.updateMatrix()
        m.setMatrixAt(j * PUFFS + p, o.matrix)
      }
    m.instanceMatrix.needsUpdate = true
  })
  const lamp = rot3(HUT, 0, 2.6, 0.4)
  const hutBoard = rot3(HUT, 0, 3.18, HUT.d / 2 + 0.09)
  const boothBoard = rot3(BOOTH, 0, 3.3, 0.67)
  const cocoaBoard = rot3(COCOA, 0, 2.15, 0.46)
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {built.shapes.map((s, i) =>
          s.kind === 'box' ? (
            <CuboidCollider key={i} args={[s.hx, s.hy, s.hz]} position={[s.x, s.y, s.z]} rotation={[0, s.ry ?? 0, 0]} />
          ) : s.kind === 'cyl' ? (
            <CylinderCollider key={i} args={[s.hh, s.r]} position={[s.x, s.y, s.z]} />
          ) : null,
        )}
        {built.slopes.map((s, i) => (
          <CuboidCollider key={`slope${i}`} args={s.half} position={s.pos} quaternion={s.q} />
        ))}
        <NameSign text="Frozen Lake" position={[6.5, 0, 27]} rotation={[0, -0.15, 0]} width={4.2} />
      </RigidBody>
      {/* what reads from anywhere: the ice, the snowbanks, the buildings' shells, the slide, the fort, the pier, the trees */}
      <mesh name="lake-ice" geometry={built.sheet} material={sheetMaterial()} receiveShadow />
      <PropMesh name="warming-hut" prop={built.hut.shell} position={[HUT.x, 0, HUT.z]} rotation={[0, HUT.yaw, 0]} />
      <PropMesh name="rental-booth" prop={built.booth.shell} position={[BOOTH.x, 0, BOOTH.z]} rotation={[0, BOOTH.yaw, 0]} />
      <PropMesh name="gazebo" prop={built.gazebo.shell} position={[GAZEBO.x, 0, GAZEBO.z]} rotation={[0, GAZEBO.yaw, 0]} snow={false} />
      <PropMesh name="toboggan-slide" prop={built.slide} position={[SLIDE.x, 0, SLIDE.z]} rotation={[0, SLIDE.yaw, 0]} />
      <PropMesh name="snow-fort" prop={built.fort} position={[FORT.x, 0, FORT.z]} rotation={[0, FORT.yaw, 0]} />
      <PropMesh name="snowbanks" prop={built.banks} />
      <PropMesh name="pier" prop={built.pier} />
      <Props name="poi-birches" prop={built.birchProp} items={green.birch} castShadow />
      <Props name="poi-birch-clumps" prop={built.clumpProp} items={green.clump} castShadow />
      <pointLight ref={light} position={lamp} color="#ffb870" intensity={16} distance={12} decay={2} />
      {/* everything small, and the interiors, only within 110 m */}
      <Detail>
        <mesh name="ice-marks" geometry={built.marks} material={decalMaterial()} receiveShadow />
        <PropMesh name="warming-hut-inside" prop={built.hut.inner} position={[HUT.x, 0, HUT.z]} rotation={[0, HUT.yaw, 0]} castShadow={false} />
        <PropMesh name="rental-booth-inside" prop={built.booth.inner} position={[BOOTH.x, 0, BOOTH.z]} rotation={[0, BOOTH.yaw, 0]} castShadow={false} />
        <PropMesh name="gazebo-band" prop={built.gazebo.inner} position={[GAZEBO.x, 0, GAZEBO.z]} rotation={[0, GAZEBO.yaw, 0]} snow={false} castShadow={false} />
        <PropMesh name="skate-rack" prop={built.rack} position={[RACK.x, 0, RACK.z]} rotation={[0, RACK.yaw, 0]} />
        <PropMesh name="resurfacer" prop={built.resurfacer} position={[RESURFACER.x, 0, RESURFACER.z]} rotation={[0, RESURFACER.yaw, 0]} />
        <PropMesh name="cocoa-cart" prop={built.cocoa} position={[COCOA.x, 0, COCOA.z]} rotation={[0, COCOA.yaw, 0]} />
        <mesh name="ice-sculptures" geometry={built.sculptures.solid!} material={iceMaterial()} castShadow receiveShadow />
        <PropMesh name="benches" prop={built.benches} />
        <PropMesh name="string-lights" prop={built.lights} castShadow={false} />
        <PropMesh name="hockey" prop={built.hockey} castShadow={false} />
        <PropMesh name="fishing-corner" prop={built.fishing} />
        <PropMesh name="fishing-shanty" prop={built.shanty} position={[SHANTY.x, ICE.y, SHANTY.z]} rotation={[0, SHANTY.yaw, 0]} />
        <PropMesh name="bonfire" prop={built.bonfire} castShadow={false} />
        <mesh name="bonfire-flames" ref={flame} geometry={built.flames} material={glowMaterial()} position={[BONFIRE.x, 0.06, BONFIRE.z]} />
        <PropMesh name="decor" prop={built.decor} />
        <Props name="poi-reeds" prop={built.reedProp} items={built.green.reeds} />
        <Props name="poi-cattails" prop={built.cattailProp} items={built.green.cattails} />
        <Props name="poi-willows" prop={built.willowProp} items={green.willow} />
        <instancedMesh name="air-poi-smoke" ref={puffs} args={[built.puffGeo, smokeMaterial(), SMOKE.length * PUFFS]} frustumCulled={false} />
        <Text font={FONT_BODY} fontSize={0.22} color="#3a2414" position={hutBoard} rotation={[0, HUT.yaw, 0]} anchorY="middle">
          WARMING HUT
        </Text>
        <Text font={FONT_DISPLAY} fontSize={0.4} color="#fff4dc" position={boothBoard} rotation={[0, BOOTH.yaw, 0]} anchorY="middle" outlineWidth={0.015} outlineColor="#1d3a48">
          SKATES
        </Text>
        <Text font={FONT_DISPLAY} fontSize={0.22} color="#8a2a22" position={cocoaBoard} rotation={[0, COCOA.yaw, 0]} anchorY="middle">
          HOT COCOA
        </Text>
      </Detail>
    </group>
  )
}
