/**
 * The lake sector's prop library: every instanced family, built once from coloured primitives (buildProp).
 * y = 0 is where a prop meets the ground (or the ice). Triangle counts are kept low: detail comes from many
 * instances, rotations, scales and per-instance paint.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roughen } from '../../materials'
import { buildProp, type Part, type Prop } from '../scatter'
import { box, cone, cyl, disc, dome, ico, rand, sph, stick, torus, warp, type V3 } from './kit'

const P = Math.PI

// palette
export const C = {
  birch: '#ece8df',
  birchDark: '#2b2b30',
  birchBase: '#4d4749',
  branch: '#5e4c48',
  twig: '#5d4c4a',
  willow: ['#9a3b2c', '#b04a33', '#7d2f25', '#c25a3a'],
  reed: ['#c9a560', '#b8944e', '#d9bb74', '#a88a4a'],
  cattail: '#6b4a2e',
  stem: '#7c7a46',
  leaf: '#9a9152',
  rock: '#b3ada6',
  granite: '#a8998d',
  ice: '#9fd4e6',
  deepIce: '#5fa9c4',
  frost: '#d8f0f7',
  crack: '#3d7f99',
  snow: '#f4f8fc',
  wood: '#8a6a4a',
  oldWood: '#8b7b69',
  darkWood: '#5a4030',
  iron: '#34363e',
  paints: ['#b5483a', '#d1a23c', '#3f8f8c', '#6b9ed6'],
  gravel: '#9a958d',
  glow: '#ffb45e',
  red: '#c8382c',
  orange: '#ff6a1a',
}

/** A flat quad lying on the ground (normal up), centred at (x, z), rotated `ry`. */
function flatQuad(w: number, d: number, x: number, z: number, ry: number, y = 0) {
  return new THREE.PlaneGeometry(w, d).rotateX(-P / 2).rotateY(ry).translate(x, y, z)
}

/** A triangular prism (gable): ridge along x, base `d` wide (z), `h` tall, `w` long. */
export function prism(w: number, h: number, d: number) {
  const s = new THREE.Shape()
  s.moveTo(-d / 2, 0)
  s.lineTo(d / 2, 0)
  s.lineTo(0, h)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
  g.translate(0, 0, -w / 2)
  g.rotateY(P / 2)
  return g
}

// ---------------------------------------------------------------------------------------------------------
// trees and plants

function birchStem(parts: Part[], R: ReturnType<typeof rand>, base: V3, lean: V3, H: number, r0: number, marks: number, branches: number) {
  const pts: V3[] = [base]
  for (let k = 1; k <= 3; k++) {
    const t = k / 3
    pts.push([base[0] + lean[0] * t * H + R.range(-0.12, 0.12), base[1] + t * H, base[2] + lean[2] * t * H + R.range(-0.12, 0.12)])
  }
  const rad = (t: number) => r0 * (1 - t * 0.78)
  for (let k = 0; k < 3; k++) parts.push(stick(pts[k], pts[k + 1], rad(k / 3), rad((k + 1) / 3), C.birch, 7))
  parts.push(stick([base[0], base[1] - 0.05, base[2]], [pts[0][0] + lean[0] * 0.9, base[1] + 0.9, pts[0][2] + lean[2] * 0.9], r0 * 1.08, r0 * 0.95, C.birchBase, 7))
  // black marks: little dark slashes facing outward
  const posAt = (t: number): V3 => {
    const f = t * 3, k = Math.min(2, Math.floor(f)), u = f - k
    const a = pts[k], b = pts[k + 1]
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
  }
  for (let i = 0; i < marks; i++) {
    const t = 0.12 + (i / marks) * 0.72 + R.range(-0.03, 0.03)
    const p = posAt(t)
    const a = R.r() * P * 2
    const rr = rad(t) + 0.006
    const w = rr * R.range(0.9, 1.6), h = R.range(0.035, 0.08)
    const g = new THREE.PlaneGeometry(w, h).rotateY(P / 2 - a).translate(p[0] + Math.cos(a) * rr, p[1], p[2] + Math.sin(a) * rr)
    parts.push({ geo: g, color: C.birchDark })
  }
  // bare branches, each forking into fine dark twigs
  const k = H / 9
  const dirOf = (a: number, el: number): V3 => [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]
  const add = (p: V3, d: V3, l: number): V3 => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]
  for (let i = 0; i < branches; i++) {
    const t = 0.4 + (i / branches) * 0.56
    const p = posAt(t)
    const a = (i / branches) * P * 2 * 1.618 + R.r()
    const el = R.range(0.6, 1.1)
    const len = (2.6 - t * 1.6) * R.range(0.8, 1.2) * k
    const dir = dirOf(a, el)
    const tip = add(p, dir, len)
    parts.push(stick(p, tip, rad(t) * 0.4, 0.012, C.branch, 4))
    // two or three twigs along the branch, each forking once at its end
    const nt = 2 + (i % 2)
    for (let j = 0; j < nt; j++) {
      const q = add(p, dir, len * (0.42 + j * 0.2 + R.range(-0.04, 0.04)))
      const ta = a + (j % 2 ? 0.75 : -0.75) + R.range(-0.3, 0.3)
      const tl = len * R.range(0.28, 0.42)
      const tw = add(q, dirOf(ta, el + R.range(0.1, 0.45)), tl)
      parts.push(stick(q, tw, 0.016 * k, 0.005, C.twig, 3))
      parts.push(stick(tw, add(tw, dirOf(ta + R.range(0.4, 0.8), el + 0.5), tl * 0.45), 0.006, 0.003, C.twig, 3))
    }
    // the tip splits into a fork of fine twigs
    for (const s of [-1, 1]) parts.push(stick(tip, add(tip, dirOf(a + s * R.range(0.45, 0.7), el + 0.35), len * R.range(0.24, 0.32)), 0.008, 0.003, C.twig, 3))
  }
  // the leader at the top, forked
  const top = pts[3]
  const lead: V3 = [top[0] + R.range(-0.1, 0.1), top[1] + 0.95 * k, top[2] + R.range(-0.1, 0.1)]
  parts.push(stick(top, lead, rad(1) * 0.95, 0.008, C.branch, 4))
  for (const s of [-1, 1]) parts.push(stick(lead, [lead[0] + s * 0.25 * k, lead[1] + 0.4 * k, lead[2] + 0.1 * k], 0.006, 0.003, C.twig, 3))
}

export function makeBirch(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  birchStem(parts, R, [0, -0.4, 0], [R.range(-0.04, 0.04), 0, R.range(-0.04, 0.04)], 9.6, 0.2, 9, 11)
  return buildProp(parts)
}

export function makeBirchClump(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * P * 2 + R.r() * 0.6
    birchStem(parts, R, [Math.cos(a) * 0.28, -0.4, Math.sin(a) * 0.28], [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], R.range(6.8, 8.6), 0.15, 6, 5)
  }
  parts.push({ geo: dome(0.9, 8, 3), color: C.snow, scale: [1, 0.45, 1] })
  return buildProp(parts)
}

export function makeWillow(seed: number) {
  const R = rand(seed)
  const parts: Part[] = [{ geo: dome(0.6, 8, 3), color: C.snow, scale: [1.25, 0.5, 1.25] }]
  for (let i = 0; i < 15; i++) {
    const a = R.r() * P * 2, out = R.range(0.35, 1.05)
    const b: V3 = [R.range(-0.25, 0.25), 0, R.range(-0.25, 0.25)]
    const h = R.range(1.0, 2.1)
    const m: V3 = [b[0] + Math.cos(a) * out * 0.45, h * 0.55, b[2] + Math.sin(a) * out * 0.45]
    const tip: V3 = [b[0] + Math.cos(a) * out, h, b[2] + Math.sin(a) * out]
    const col = R.pick(C.willow)
    parts.push(stick(b, m, 0.035, 0.024, col, 4))
    parts.push(stick(m, tip, 0.024, 0.008, col, 4))
  }
  return buildProp(parts)
}

export function makeReeds(seed: number) {
  const R = rand(seed)
  const parts: Part[] = [{ geo: dome(0.36, 6, 2), color: C.snow, scale: [1.2, 0.55, 1.2] }]
  for (let i = 0; i < 15; i++) {
    const a = R.r() * P * 2, out = R.range(0.1, 0.55)
    const b: V3 = [Math.cos(a) * R.range(0, 0.22), 0, Math.sin(a) * R.range(0, 0.22)]
    const h = R.range(0.8, 1.75)
    const tip: V3 = [b[0] + Math.cos(a) * out, h, b[2] + Math.sin(a) * out]
    const col = R.pick(C.reed)
    parts.push(stick(b, tip, 0.03, 0.004, col, 3))
    if (i % 4 === 0) parts.push({ geo: cone(0.035, 0.24, 4), color: '#b08a52', pos: [tip[0], tip[1] - 0.1, tip[2]], rot: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] })
  }
  return buildProp(parts)
}

export function makeCattails(seed: number) {
  const R = rand(seed)
  const parts: Part[] = [{ geo: dome(0.32, 6, 2), color: C.snow, scale: [1.2, 0.5, 1.2] }]
  for (let i = 0; i < 6; i++) {
    const a = R.r() * P * 2, out = R.range(0.04, 0.25)
    const b: V3 = [Math.cos(a) * R.range(0, 0.2), 0, Math.sin(a) * R.range(0, 0.2)]
    const h = R.range(1.35, 2.1)
    const tip: V3 = [b[0] + Math.cos(a) * out, h, b[2] + Math.sin(a) * out]
    parts.push(stick(b, tip, 0.018, 0.01, C.stem, 3))
    const f = 0.8
    const hp: V3 = [b[0] + (tip[0] - b[0]) * f, b[1] + (tip[1] - b[1]) * f, b[2] + (tip[2] - b[2]) * f]
    parts.push({ geo: cyl(0.052, 0.052, 0.3, 5), color: C.cattail, pos: hp, rot: [(tip[2] - b[2]) * 0.4, 0, -(tip[0] - b[0]) * 0.4] })
  }
  for (let i = 0; i < 6; i++) {
    const a = R.r() * P * 2, out = R.range(0.3, 0.7)
    parts.push(stick([0, 0, 0], [Math.cos(a) * out, R.range(0.9, 1.5), Math.sin(a) * out], 0.035, 0.003, i % 2 ? C.leaf : '#b39c62', 3))
  }
  return buildProp(parts)
}

/** Dry grass poking through the snow: a tuft of bent gold and tan blades. */
export function makeGrass(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  for (let i = 0; i < 9; i++) {
    const a = R.r() * P * 2, out = R.range(0.08, 0.32)
    const b: V3 = [Math.cos(a) * R.range(0, 0.12), -0.05, Math.sin(a) * R.range(0, 0.12)]
    const h = R.range(0.3, 0.72)
    const m: V3 = [b[0] + Math.cos(a) * out * 0.35, h * 0.6, b[2] + Math.sin(a) * out * 0.35]
    const tip: V3 = [b[0] + Math.cos(a) * out, h, b[2] + Math.sin(a) * out]
    const col = R.pick(['#c9a560', '#b8944e', '#d9c08a', '#a08050', '#cdb27a'])
    parts.push(stick(b, m, 0.016, 0.01, col, 3))
    parts.push(stick(m, tip, 0.01, 0.002, col, 3))
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// rock

function boulderGeo(detail: number, seed: number, angular = false) {
  let g: THREE.BufferGeometry = roughen(ico(1, detail), angular ? 0.12 : 0.2, angular ? 1.1 : 1.9, seed)
  g.scale(1, angular ? 0.8 : 0.72, 1)
  g.translate(0, 0.42, 0)
  if (angular) {
    g = g.toNonIndexed()
    g.computeVertexNormals()
  }
  return g
}

/** A rounded glacial erratic (instance colour varies the stone); sinks ~0.3 of its height. */
export const makeErratic = (detail = 1, seed = 7) => buildProp([{ geo: boulderGeo(detail, seed), color: C.rock }])
/** Warm-grey angular granite (the border toward Rushmore). */
export const makeGranite = () =>
  buildProp([
    { geo: boulderGeo(0, 3, true), color: C.granite, scale: [1.3, 1.1, 1] },
    { geo: boulderGeo(0, 9, true), color: '#9b8e84', pos: [1.0, 0, 0.6], scale: [0.6, 0.55, 0.6], rot: [0, 1.2, 0] },
  ])
/** A cluster of small shore stones. */
export function makeStones(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  for (let i = 0; i < 5; i++) {
    const s = R.range(0.16, 0.4)
    parts.push({ geo: boulderGeo(0, seed + i, true), color: R.pick(['#a39d96', '#8f8b88', '#b8b0a6', '#7f8592']), pos: [R.range(-0.8, 0.8), -s * 0.3, R.range(-0.8, 0.8)], scale: [s * 1.3, s, s], rot: [0, R.r() * 6, 0] })
  }
  return buildProp(parts)
}
export function makeCairn() {
  const parts: Part[] = []
  let y = 0
  const sizes = [0.55, 0.44, 0.36, 0.28, 0.2]
  sizes.forEach((s, i) => {
    parts.push({ geo: boulderGeo(0, 20 + i, true), color: ['#a7a19a', '#8f8a86', '#b5ada3', '#9a958d', '#c0b8ae'][i], pos: [i % 2 ? 0.05 : -0.04, y - s * 0.1, 0], scale: [s * 1.2, s * 0.6, s], rot: [0, i * 1.3, 0] })
    y += s * 0.8
  })
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// ice

/** A jumble of tilted ice slabs (shorelines, the pressure ridge's small stuff). For the glossy ice material. */
export function makeIceJumble(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  const cols = ['#a9dcea', '#c6ecf5', '#8fd0e3', '#dff4fa', '#7fc3da']
  for (let i = 0; i < 5; i++) {
    const w = R.range(0.6, 1.5), h = R.range(0.7, 1.9)
    parts.push({ geo: box(w, h, R.range(0.12, 0.22)), color: R.pick(cols), pos: [R.range(-0.9, 0.9), h * 0.22, R.range(-0.7, 0.7)], rot: [R.range(-0.9, 0.9), R.r() * P, R.range(-0.5, 0.5)] })
  }
  return buildProp(parts)
}
/** One big unit slab (scaled per instance): the pressure ridge, the shove of the icefall. */
export const makeSlab = () => {
  const g = box(1, 1, 1)
  g.translate(0, 0.5, 0)
  return buildProp([{ geo: g, color: '#ffffff' }])
}
/** A neat stack of cut ice blocks. */
export function makeIceBlocks(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  const rows = [4, 3, 2]
  rows.forEach((n, k) => {
    for (let i = 0; i < n; i++) parts.push({ geo: box(0.86, 0.52, 0.62), color: R.pick(['#cdeef7', '#b9e5f1', '#dff5fb']), pos: [(i - (n - 1) / 2) * 0.9 + R.range(-0.04, 0.04), 0.26 + k * 0.53, R.range(-0.04, 0.04)], rot: [0, R.range(-0.06, 0.06), 0] })
  })
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// on the ice

/** A fishing hole: dark water, a slushy ring and a few chunks of cut ice. (decal material) */
export function makeHole() {
  const parts: Part[] = [
    { geo: disc(0.48, 12), color: '#0c2f3c', pos: [0, 0.012, 0] },
    // the slush ring lies flat and round round the hole (squashed in height, as the POI corner's is)
    { geo: torus(0.58, 0.1, 3, 12).rotateX(P / 2), color: '#eef6fa', pos: [0, 0.02, 0], scale: [1, 0.45, 1] },
  ]
  ;[0.5, 2.3, 4.1].forEach((a, i) => parts.push({ geo: box(0.2, 0.1, 0.15), color: '#d6f0f8', pos: [Math.cos(a) * 0.95, 0.05, Math.sin(a) * 0.95], rot: [0, a, 0.2 * i] }))
  return buildProp(parts)
}
/** A tip-up: crossed sticks over a hole with an orange flag sprung up on a bent rod. */
export function makeTipup() {
  return buildProp([
    { geo: box(0.7, 0.04, 0.05), color: C.darkWood, pos: [0, 0.03, 0] },
    { geo: box(0.05, 0.04, 0.7), color: C.darkWood, pos: [0, 0.07, 0] },
    stick([0, 0.08, 0], [0.04, 0.62, 0.06], 0.014, 0.01, '#2b2b30', 4),
    stick([0.04, 0.62, 0.06], [0.2, 0.86, 0.18], 0.01, 0.008, '#2b2b30', 4),
    { geo: box(0.2, 0.15, 0.012), color: C.orange, pos: [0.3, 0.86, 0.18], rot: [0, -0.6, 0] },
  ])
}
/** An ice-fishing shanty on skids (white body: paint it with instance colours). Door +Z. */
export function makeShanty() {
  const parts: Part[] = [
    { geo: box(0.14, 0.14, 2.9), color: '#6a5a4c', pos: [-0.82, 0.07, 0] },
    { geo: box(0.14, 0.14, 2.9), color: '#6a5a4c', pos: [0.82, 0.07, 0] },
    { geo: box(0.14, 0.12, 0.4), color: '#6a5a4c', pos: [-0.82, 0.14, 1.55], rot: [-0.6, 0, 0] },
    { geo: box(0.14, 0.12, 0.4), color: '#6a5a4c', pos: [0.82, 0.14, 1.55], rot: [-0.6, 0, 0] },
    { geo: box(2.1, 0.14, 2.6), color: '#776655', pos: [0, 0.21, 0] },
    { geo: box(2.0, 1.9, 2.4), color: '#ffffff', pos: [0, 1.23, 0] },
    { geo: prism(2.0, 0.55, 2.4), color: '#ffffff', pos: [0, 2.18, 0] },
    { geo: box(2.3, 0.1, 1.42), color: '#4a4048', pos: [0, 2.46, 0.6], rot: [0.43, 0, 0] },
    { geo: box(2.3, 0.1, 1.42), color: '#4a4048', pos: [0, 2.46, -0.6], rot: [-0.43, 0, 0] },
    { geo: box(0.82, 1.5, 0.06), color: '#463a36', pos: [0, 1.03, 1.21] },
    { geo: box(0.06, 0.06, 0.06), color: '#c9a23a', pos: [0.3, 1.0, 1.25] },
    { geo: box(0.7, 0.12, 0.36), color: '#776655', pos: [0, 0.12, 1.45] },
    { geo: cyl(0.07, 0.07, 1.25, 6), color: '#2f3036', pos: [0.62, 2.75, -0.75] },
    { geo: cone(0.15, 0.14, 6), color: '#2f3036', pos: [0.62, 3.42, -0.75] },
  ]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geo: box(0.1, 1.9, 0.1), color: '#f6efe2', pos: [sx * 1.0, 1.23, sz * 1.2] })
  parts.push({ geo: box(0.03, 0.42, 0.52), color: '#ffcf8a', glow: true, intensity: 2.4, pos: [1.01, 1.45, 0.1] })
  parts.push({ geo: box(0.03, 0.42, 0.52), color: '#ffcf8a', glow: true, intensity: 2.4, pos: [-1.01, 1.45, -0.2] })
  parts.push({ geo: box(0.13, 0.17, 0.13), color: C.glow, glow: true, intensity: 2.8, pos: [-0.62, 1.75, 1.32] })
  return buildProp(parts)
}
/** Where a shanty's chimney puffs (local). */
export const SHANTY_CHIMNEY: V3 = [0.62, 3.55, -0.75]

export function makeSled(ice: boolean) {
  const parts: Part[] = []
  for (const sx of [-0.3, 0.3]) {
    parts.push({ geo: box(0.05, 0.06, 1.6), color: '#3e3430', pos: [sx, 0.03, 0] })
    parts.push({ geo: box(0.05, 0.06, 0.32), color: '#3e3430', pos: [sx, 0.13, 0.86], rot: [-0.9, 0, 0] })
    for (const sz of [-0.55, 0.55]) parts.push({ geo: box(0.04, 0.18, 0.04), color: '#6e5444', pos: [sx, 0.12, sz] })
  }
  parts.push({ geo: box(0.72, 0.045, 1.35), color: '#9a7a52', pos: [0, 0.22, 0] })
  parts.push(stick([0, 0.2, 1.0], [0.15, 0.02, 1.8], 0.012, 0.012, '#c9b48a', 3))
  if (ice) {
    for (let i = 0; i < 6; i++) parts.push({ geo: box(0.32, 0.24, 0.3), color: ['#cdeef7', '#b9e5f1', '#dff5fb'][i % 3], pos: [((i % 2) - 0.5) * 0.34, 0.37 + Math.floor(i / 4) * 0.25, ((Math.floor(i / 2) % 2) - 0.5) * 0.4 + (i >= 4 ? 0.2 : 0)], rot: [0, (i % 3) * 0.05, 0] })
  } else {
    parts.push({ geo: cyl(0.15, 0.15, 0.62, 8).rotateZ(P / 2), color: '#3f6f8f', pos: [0, 0.39, -0.32] })
    parts.push({ geo: box(0.42, 0.3, 0.36), color: '#8a5a3a', pos: [0.05, 0.39, 0.26] })
    parts.push(stick([-0.28, 0.26, 0.55], [0.22, 0.52, -0.6], 0.028, 0.028, '#8a8f99', 5))
    parts.push({ geo: box(0.36, 0.04, 0.04), color: '#2b2b30', pos: [0.22, 0.54, -0.6], rot: [0, 0.5, 0] })
  }
  return buildProp(parts)
}

export function makeBench() {
  return buildProp([
    { geo: box(0.08, 0.46, 0.44), color: C.darkWood, pos: [-0.78, 0.23, 0] },
    { geo: box(0.08, 0.46, 0.44), color: C.darkWood, pos: [0.78, 0.23, 0] },
    { geo: box(1.8, 0.06, 0.2), color: C.wood, pos: [0, 0.48, 0.11] },
    { geo: box(1.8, 0.06, 0.2), color: C.wood, pos: [0, 0.48, -0.11] },
    { geo: box(0.07, 0.5, 0.07), color: C.darkWood, pos: [-0.78, 0.72, -0.21], rot: [-0.12, 0, 0] },
    { geo: box(0.07, 0.5, 0.07), color: C.darkWood, pos: [0.78, 0.72, -0.21], rot: [-0.12, 0, 0] },
    { geo: box(1.8, 0.22, 0.05), color: C.wood, pos: [0, 0.82, -0.24], rot: [-0.12, 0, 0] },
  ])
}

/** A snow-dusted dock segment 2.2 × 4 m, deck 0.45 m up, posts frozen into the ice. */
export function makeDock() {
  const parts: Part[] = [{ geo: box(2.2, 0.1, 4.0), color: C.oldWood, pos: [0, 0.45, 0] }]
  for (const sx of [-1.1, 1.1]) parts.push({ geo: box(0.09, 0.18, 4.0), color: '#6f6254', pos: [sx, 0.42, 0] })
  for (const sx of [-1.05, 1.05]) for (const sz of [-1.8, 1.8]) parts.push({ geo: cyl(0.1, 0.11, 1.5, 6), color: '#6a5e52', pos: [sx, 0.05, sz] })
  for (let i = 0; i < 4; i++) parts.push({ geo: box(2.2, 0.012, 0.03), color: '#5a4c40', pos: [0, 0.505, -1.5 + i]  })
  return buildProp(parts)
}

export function makeLantern() {
  return buildProp([
    { geo: cyl(0.06, 0.085, 3.2, 6), color: C.iron, pos: [0, 1.6, 0] },
    { geo: cone(0.2, 0.3, 6), color: C.iron, pos: [0, 0.15, 0] },
    { geo: box(0.55, 0.05, 0.05), color: C.iron, pos: [0.24, 3.05, 0] },
    stick([0.05, 2.75, 0], [0.4, 3.04, 0], 0.02, 0.02, C.iron, 4),
    { geo: cone(0.2, 0.16, 4), color: '#2b2b30', pos: [0.46, 2.92, 0], rot: [0, P / 4, 0] },
    { geo: box(0.24, 0.04, 0.24), color: '#2b2b30', pos: [0.46, 2.55, 0] },
    { geo: box(0.19, 0.3, 0.19), color: C.glow, glow: true, intensity: 2.7, pos: [0.46, 2.71, 0] },
  ])
}

/**
 * A camp hole's fishing station (fishing.md §4, the same pieces as the POI corner's): origin at the hole's centre on
 * the ice, +Z from the hole to the seat (u), and w (u turned a quarter left) along −X. An upturned bucket to sit on at
 * 1.25u, the forked rod rest at 0.75u − 0.4w, and the lantern pole at −0.9u + 0.9w: birch, an iron arm over toward
 * the hole, the lantern hanging from it with its warm core, and the blue and cream pennant streaming away from the
 * hole. The hole is the camp's own (the `holes` decal); the resting rod is drawn by the fishing feature.
 */
export function makeFishStation() {
  const parts: Part[] = [
    { geo: cyl(0.16, 0.2, 0.38, 12), color: '#7d8a97', pos: [0, 0.19, 1.25] },
    { geo: torus(0.2, 0.012, 3, 12).rotateX(P / 2), color: '#5f6b77', pos: [0, 0.02, 1.25] },
    { geo: disc(0.16, 12), color: '#8e9aa6', pos: [0, 0.381, 1.25] },
  ]
  const [rx, rz] = [0.4, 0.75]
  parts.push(stick([rx, 0, rz], [rx, 0.5, rz], 0.03, 0.025, '#7a5236', 4))
  parts.push(stick([rx, 0.48, rz], [rx + 0.06, 0.62, rz + 0.03], 0.018, 0.014, '#7a5236', 3))
  parts.push(stick([rx, 0.48, rz], [rx - 0.05, 0.62, rz - 0.04], 0.018, 0.014, '#7a5236', 3))
  const [lx, lz] = [-0.9, -0.9]
  const dl = Math.hypot(lx, lz)
  const [ax, az] = [lx - (lx / dl) * 0.32, lz - (lz / dl) * 0.32]
  parts.push(stick([lx, 0, lz], [lx, 1.9, lz], 0.045, 0.035, '#e8e2d4', 5))
  parts.push(stick([lx, 1.82, lz], [ax, 1.82, az], 0.014, 0.012, '#3a3d46', 3))
  parts.push(stick([ax, 1.82, az], [ax, 1.72, az], 0.006, 0.006, '#3a3d46', 3))
  parts.push({ geo: box(0.15, 0.02, 0.15), color: '#2b2b30', pos: [ax, 1.71, az] })
  parts.push({ geo: box(0.15, 0.02, 0.15), color: '#2b2b30', pos: [ax, 1.5, az] })
  for (const [ox, oz] of [[0.07, 0.07], [-0.07, 0.07], [0.07, -0.07], [-0.07, -0.07]]) parts.push({ geo: box(0.012, 0.21, 0.012), color: '#2b2b30', pos: [ax + ox, 1.605, az + oz] })
  parts.push({ geo: ico(0.055, 0), color: '#ffc76a', glow: true, intensity: 2.6, pos: [ax, 1.6, az] })
  const [fx, fz] = [lx / dl, lz / dl]
  const fyaw = Math.atan2(-fz, fx)
  parts.push({ geo: box(0.3, 0.17, 0.012), color: '#2b4f9e', pos: [lx + fx * 0.18, 1.8, lz + fz * 0.18], rot: [0, fyaw, 0] })
  parts.push({ geo: box(0.3, 0.045, 0.016), color: '#f4e9d0', pos: [lx + fx * 0.18, 1.8, lz + fz * 0.18], rot: [0, fyaw, 0] })
  return buildProp(parts)
}

/** A fish-drying rack: two A-frames, a pole and a row of fish. */
export function makeRack() {
  const parts: Part[] = []
  for (const x of [-1.1, 1.1]) {
    parts.push(stick([x, 0, -0.4], [x, 1.75, 0], 0.04, 0.03, C.darkWood, 4))
    parts.push(stick([x, 0, 0.4], [x, 1.75, 0], 0.04, 0.03, C.darkWood, 4))
  }
  parts.push(stick([-1.25, 1.68, 0], [1.25, 1.68, 0], 0.035, 0.035, C.wood, 5))
  for (let i = 0; i < 7; i++) {
    const x = -0.9 + i * 0.3
    parts.push(stick([x, 1.68, 0], [x, 1.45, 0], 0.005, 0.005, '#d8cdb8', 3))
    parts.push({ geo: sph(0.07, 6, 4), color: i % 3 === 1 ? '#b8a27a' : '#9aa6b2', pos: [x, 1.28, 0], scale: [0.45, 2.4, 1] })
    parts.push({ geo: cone(0.06, 0.1, 4), color: '#7f8a96', pos: [x, 1.08, 0], rot: [P, 0, 0], scale: [0.4, 1, 1] })
  }
  return buildProp(parts)
}

export function makeBuoy() {
  return buildProp([
    { geo: sph(0.42, 9, 6), color: C.red, pos: [0, 0.08, 0], scale: [1, 0.85, 1] },
    { geo: torus(0.39, 0.05, 3, 10).rotateX(P / 2), color: '#f2f2ee', pos: [0, 0.2, 0] },
    stick([0, 0.35, 0], [0, 1.05, 0], 0.03, 0.025, '#2b2b30', 4),
    { geo: sph(0.07, 6, 4), color: '#f2f2ee', pos: [0, 1.08, 0] },
  ])
}

export function makeRingPost() {
  const parts: Part[] = [
    { geo: box(0.12, 1.55, 0.12), color: '#6b5a48', pos: [0, 0.77, 0] },
    { geo: box(0.36, 0.05, 0.3), color: '#4a3e34', pos: [0, 1.57, 0.04] },
    { geo: box(0.1, 0.1, 0.12), color: '#4a3e34', pos: [0, 1.28, 0.1] },
  ]
  for (let k = 0; k < 4; k++) parts.push({ geo: torus(0.3, 0.065, 4, 4, P / 2).rotateZ((k * P) / 2), color: k % 2 ? '#f2f2ee' : '#d43a2c', pos: [0, 0.98, 0.14] })
  return buildProp(parts)
}

/** A red warning board with a white border (the THIN ICE lettering is a label in front). Faces +Z. */
export function makeSign() {
  const W = '#f4f1ea'
  return buildProp([
    stick([0, -0.1, 0], [0, 1.95, 0], 0.05, 0.045, '#5a4a3e', 5),
    { geo: box(1.0, 0.5, 0.04), color: '#c23a2e', pos: [0, 1.62, 0.05] },
    { geo: box(1.0, 0.04, 0.05), color: W, pos: [0, 1.85, 0.055] },
    { geo: box(1.0, 0.04, 0.05), color: W, pos: [0, 1.39, 0.055] },
    { geo: box(0.04, 0.5, 0.05), color: W, pos: [-0.48, 1.62, 0.055] },
    { geo: box(0.04, 0.5, 0.05), color: W, pos: [0.48, 1.62, 0.055] },
    { geo: box(1.06, 0.06, 0.06), color: '#4a3e34', pos: [0, 1.9, 0.05] },
  ])
}

export function makeLodge(seed: number) {
  const R = rand(seed)
  const parts: Part[] = [{ geo: dome(2.2, 10, 4), color: '#6e5442', scale: [1, 0.58, 0.9] }]
  for (let i = 0; i < 28; i++) {
    const a = R.r() * P * 2, e = R.range(0.08, 1.1)
    const p: V3 = [Math.cos(a) * Math.cos(e) * 2.15, Math.sin(e) * 2.15 * 0.58, Math.sin(a) * Math.cos(e) * 2.15 * 0.9]
    const t = R.r() * P * 2, len = R.range(0.7, 1.4)
    const d: V3 = [Math.cos(t) * len, R.range(-0.25, 0.35) * len, Math.sin(t) * len]
    parts.push(stick([p[0] - d[0] / 2, p[1] - d[1] / 2, p[2] - d[2] / 2], [p[0] + d[0] / 2, p[1] + d[1] / 2, p[2] + d[2] / 2], 0.045, 0.035, R.pick(['#5a4232', '#7a5a40', '#8a6a4c', '#4a3628']), 4))
  }
  // long peeled sticks poking out of the pile, and a few lying against its foot
  for (let i = 0; i < 12; i++) {
    const a = R.r() * P * 2, e = R.range(0.25, 1.2)
    const o: V3 = [Math.cos(a) * Math.cos(e), Math.sin(e) * 0.58, Math.sin(a) * Math.cos(e) * 0.9]
    const len = R.range(0.9, 1.7)
    parts.push(stick([o[0] * 1.2, o[1] * 1.2, o[2] * 1.2], [o[0] * (2.2 + len), o[1] * (2.2 + len) + R.range(-0.1, 0.4), o[2] * (2.2 + len)], 0.04, 0.025, R.pick(['#8a6a4c', '#a8865e', '#6e5442']), 4))
  }
  for (let i = 0; i < 5; i++) {
    const a = R.r() * P * 2
    const x = Math.cos(a) * 2.3, z = Math.sin(a) * 2.0
    parts.push(stick([x, 0.05, z], [x + Math.cos(a + 1.4) * 1.4, 0.1, z + Math.sin(a + 1.4) * 1.4], 0.05, 0.04, '#7a5a40', 4))
  }
  return buildProp(parts)
}

/**
 * A soft snow drift: a smooth main mound with two smaller lobes, each falling to the ground tangentially (no
 * lip, so it melts into the snowfield), the rim tucked just under the ground. About 2.7 x 1.9 m, 0.5 m tall.
 */
export function makeDrift(seed = 17) {
  const R = rand(seed)
  const lobes = [
    [0, 0, 1, 1],
    [R.range(0.45, 0.7), R.range(-0.25, 0.25), R.range(0.5, 0.65), R.range(0.55, 0.75)],
    [R.range(-0.75, -0.45), R.range(-0.25, 0.25), R.range(0.4, 0.55), R.range(0.4, 0.6)],
  ]
  const hAt = (x: number, z: number) => {
    let h = -0.1
    for (const [lx, lz, lr, lh] of lobes) {
      const d = Math.hypot(x - lx, (z - lz) * 1.2) / lr
      if (d < 1) h = Math.max(h, lh * Math.pow(0.5 + 0.5 * Math.cos(P * d), 1.25))
    }
    return h * 0.5
  }
  const SEG = 22, RING = 8, RX = 1.45, RZ = 0.95
  const pos: number[] = [0, hAt(0, 0), 0]
  const idx: number[] = []
  for (let k = 1; k <= RING; k++)
    for (let j = 0; j < SEG; j++) {
      const f = Math.pow(k / RING, 0.85), a = (j / SEG) * P * 2
      const x = Math.cos(a) * RX * f, z = Math.sin(a) * RZ * f
      pos.push(x, k === RING ? -0.06 : hAt(x, z), z)
    }
  const v = (k: number, j: number) => (k === 0 ? 0 : 1 + (k - 1) * SEG + (j % SEG))
  for (let j = 0; j < SEG; j++) idx.push(0, v(1, j + 1), v(1, j))
  for (let k = 1; k < RING; k++)
    for (let j = 0; j < SEG; j++) {
      idx.push(v(k, j), v(k, j + 1), v(k + 1, j))
      idx.push(v(k, j + 1), v(k + 1, j + 1), v(k + 1, j))
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return buildProp([{ geo: g, color: C.snow }])
}
/** Snow wisps lying on the ice. */
export const makeWisp = () => buildProp([{ geo: dome(1, 8, 2), color: '#f6fafd', scale: [2.4, 0.07, 0.6] }, { geo: dome(1, 8, 2), color: '#f6fafd', pos: [1.6, 0, 0.5], scale: [1.2, 0.05, 0.35] }])

export function makeLog(seed: number) {
  const R = rand(seed)
  const parts: Part[] = [stick([-1.5, 0.17, 0], [1.5, 0.15, 0.05], 0.18, 0.15, C.birch, 7, false)]
  for (let i = 0; i < 5; i++) {
    const x = -1.2 + i * 0.6 + R.range(-0.1, 0.1)
    parts.push({ geo: new THREE.PlaneGeometry(0.22, 0.05), color: C.birchDark, pos: [x, 0.17 + Math.sin(i) * 0.1, 0.17], rot: [0, 0, R.range(-0.3, 0.3)] })
  }
  parts.push(stick([0.4, 0.25, 0.05], [0.7, 0.6, 0.35], 0.04, 0.015, C.branch, 4))
  parts.push(stick([-0.7, 0.25, 0], [-1.0, 0.55, -0.3], 0.035, 0.012, C.branch, 4))
  return buildProp(parts)
}

/** A fire barrel with stools around it (flames glow). */
export function makeFireCamp() {
  const parts: Part[] = [
    { geo: cyl(0.3, 0.32, 0.85, 10), color: '#5a3f35', pos: [0, 0.425, 0] },
    { geo: torus(0.31, 0.03, 3, 10).rotateX(P / 2), color: '#2e2a2c', pos: [0, 0.85, 0] },
    { geo: torus(0.32, 0.025, 3, 10).rotateX(P / 2), color: '#2e2a2c', pos: [0, 0.3, 0] },
    { geo: cone(0.2, 0.5, 5), color: '#ff7a24', glow: true, intensity: 3.2, pos: [0, 1.05, 0] },
    { geo: cone(0.12, 0.42, 5), color: '#ffd27a', glow: true, intensity: 3.4, pos: [0.08, 1.08, 0.05] },
    { geo: box(0.08, 0.06, 0.02), color: '#ff9a3a', glow: true, intensity: 2.6, pos: [0, 0.55, 0.32] },
    { geo: box(0.08, 0.06, 0.02), color: '#ff9a3a', glow: true, intensity: 2.6, pos: [0.18, 0.4, 0.27] },
  ]
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * P * 2 + 0.4, r = 1.45
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    parts.push({ geo: cyl(0.2, 0.2, 0.06, 8), color: C.wood, pos: [x, 0.45, z] })
    for (let k = 0; k < 3; k++) {
      const b = (k / 3) * P * 2
      parts.push(stick([x + Math.cos(b) * 0.17, 0, z + Math.sin(b) * 0.17], [x + Math.cos(b) * 0.1, 0.43, z + Math.sin(b) * 0.1], 0.022, 0.02, C.darkWood, 4))
    }
  }
  parts.push({ geo: box(0.5, 0.36, 0.4), color: '#8a5a3a', pos: [0.75, 0.18, -0.95], rot: [0, 0.4, 0] })
  parts.push({ geo: cyl(0.1, 0.12, 0.2, 8), color: '#3a3d46', pos: [0.72, 0.46, -0.95] })
  return buildProp(parts)
}

/** A weathered pier post (unit height; scale y per instance). */
export const makePost = () => buildProp([{ geo: cyl(0.13, 0.15, 1, 6).translate(0, 0.5, 0), color: '#6a5e52' }, { geo: torus(0.15, 0.03, 3, 6).rotateX(P / 2), color: '#4a4038', pos: [0, 0.75, 0] }])

/** A frozen spray mound at the foot of the icefall (unit; scale per instance). */
export const makeMound = () => buildProp([{ geo: dome(1, 12, 5), color: '#cfe9f3' }, { geo: dome(0.55, 8, 3), color: '#e2f4fa', pos: [0.5, 0.55, 0.2] }])

/** A serac: a leaning shard of glacier ice with a broken, sloping top (unit; scale per instance). */
export function makeSerac(seed: number) {
  const R = rand(seed)
  const g = warp(new THREE.BoxGeometry(1, 1, 1, 2, 3, 2).translate(0, 0.5, 0), (v) => {
    const k = 1 - v.y * 0.42
    v.x = v.x * k + Math.sin(v.y * 4 + seed) * 0.06
    v.z = v.z * k + Math.cos(v.y * 3 + seed) * 0.06
    // a broken top: sloping one way, a notch, never flat (flat tops in a row read as battlements)
    if (v.y > 0.99) v.y += v.x * 0.7 - Math.abs(v.z) * 0.25 + (Math.sin(v.x * 9 + seed) + Math.cos(v.z * 7)) * 0.08
  })
  const g2 = warp(new THREE.BoxGeometry(0.6, 0.6, 0.6, 1, 2, 1).translate(0, 0.3, 0), (v) => {
    v.x += Math.sin(v.y * 5) * 0.05
    if (v.y > 0.59) v.y -= v.z * 0.5
  })
  return buildProp([
    { geo: g, color: '#b4dcea' },
    { geo: g2, color: '#c9e8f2', pos: [0.55 + R.range(-0.1, 0.1), 0, 0.3], rot: [0, 0.6, 0.15] },
  ])
}

// ---------------------------------------------------------------------------------------------------------
// decals lying on the ice (decal material)

/** A long meandering crack in the ice with a few short side branches (decal). */
export function makeCrack(seed: number) {
  const R = rand(seed)
  const parts: THREE.BufferGeometry[] = []
  const seg = (x0: number, z0: number, x1: number, z1: number, w: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    parts.push(flatQuad(len + w, w, (x0 + x1) / 2, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0), 0.012))
  }
  let x = -3.2, z = 0, a = R.range(-0.3, 0.3)
  for (let i = 0; i < 9; i++) {
    const st = R.range(0.55, 0.95)
    a += R.range(-0.55, 0.55)
    a *= 0.8
    const nx = x + Math.cos(a) * st, nz = z + Math.sin(a) * st
    seg(x, z, nx, nz, 0.055 - i * 0.002)
    if (i % 3 === 1) {
      let bx = nx, bz = nz, b = a + (R.r() < 0.5 ? 1 : -1) * R.range(0.6, 1.2)
      for (let k = 0; k < 3; k++) {
        const l = R.range(0.3, 0.6)
        b += R.range(-0.4, 0.4)
        const cx = bx + Math.cos(b) * l, cz = bz + Math.sin(b) * l
        seg(bx, bz, cx, cz, 0.035 - k * 0.008)
        bx = cx
        bz = cz
      }
    }
    x = nx
    z = nz
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!
  return buildProp([{ geo: g, color: C.crack }])
}
export function makeBubbles(seed: number) {
  const R = rand(seed)
  const parts: Part[] = []
  for (let i = 0; i < 10; i++) {
    const r = R.range(0.05, 0.17)
    parts.push({ geo: disc(r, 6), color: i % 3 ? '#eef8fc' : '#bfe4f0', pos: [R.range(-0.8, 0.8), 0.012 + i * 0.0005, R.range(-0.8, 0.8)] })
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// critters that stand still

/** An arctic fox sitting, staring down (into a fishing hole). Faces +Z. */
export function makeSittingFox() {
  const W = '#f3efe6'
  return buildProp([
    { geo: sph(0.2, 8, 6), color: W, pos: [0, 0.28, -0.02], scale: [1, 1.25, 1.35], rot: [-0.55, 0, 0] },
    { geo: sph(0.13, 8, 6), color: W, pos: [0, 0.55, 0.16], scale: [1, 0.92, 1.1] },
    { geo: cone(0.065, 0.18, 5).rotateX(P / 2), color: W, pos: [0, 0.5, 0.31], rot: [0.5, 0, 0] },
    { geo: sph(0.022, 4, 3), color: '#222226', pos: [0, 0.455, 0.39] },
    { geo: cone(0.05, 0.13, 4), color: W, pos: [-0.075, 0.69, 0.12] },
    { geo: cone(0.05, 0.13, 4), color: W, pos: [0.075, 0.69, 0.12] },
    { geo: sph(0.1, 7, 5), color: '#ece6da', pos: [0.2, 0.09, 0.08], scale: [1, 0.9, 3.0], rot: [0, -0.5, 0] },
    stick([-0.07, 0, 0.12], [-0.06, 0.3, 0.1], 0.03, 0.03, W, 4),
    stick([0.07, 0, 0.12], [0.06, 0.3, 0.1], 0.03, 0.03, W, 4),
  ])
}

/**
 * A white-tailed deer in its grey-brown winter coat, facing +Z: pale belly and throat, white tail, dark muzzle.
 * `graze` lowers its head to paw at the snow; the head-up one is a buck with antlers.
 */
export function makeDeer(graze: boolean) {
  const coat = '#8d7660', pale = '#e2d6c2', dark = '#2e2622', hoof = '#3a302a'
  const parts: Part[] = [
    { geo: sph(0.3, 10, 7), color: coat, pos: [0, 0.98, 0], scale: [0.78, 0.82, 1.75] },
    { geo: sph(0.24, 8, 6), color: pale, pos: [0, 0.86, 0.04], scale: [0.8, 0.55, 1.6] },
    { geo: cone(0.07, 0.2, 5), color: '#f6f2ea', pos: [0, 1.08, -0.56], rot: [-2.3, 0, 0] },
  ]
  // legs: thighs, then thin shanks down to dark hooves (front pair splayed a little when grazing)
  for (const [x, z, fz] of [[-0.12, 0.34, graze ? 0.46 : 0.38], [0.12, 0.34, graze ? 0.4 : 0.36], [-0.12, -0.34, -0.36], [0.12, -0.34, -0.4]]) {
    parts.push(stick([x, 0.98, z], [x, 0.55, (z + fz) / 2], 0.07, 0.045, coat, 5))
    parts.push(stick([x, 0.55, (z + fz) / 2], [x, 0.06, fz], 0.032, 0.026, coat, 4))
    parts.push({ geo: cyl(0.03, 0.035, 0.07, 5), color: hoof, pos: [x, 0.035, fz] })
  }
  // neck and head
  const neckTop: V3 = graze ? [0, 0.52, 0.86] : [0, 1.5, 0.62]
  parts.push(stick([0, 1.08, 0.42], neckTop, 0.11, 0.08, coat, 6))
  parts.push(stick([0, 1.0, 0.44], [neckTop[0], neckTop[1] - 0.04, neckTop[2] - 0.02], 0.07, 0.05, pale, 5))
  const hd: V3 = graze ? [0, 0.3, 1.0] : [0, 1.58, 0.75]
  const tilt = graze ? 1.1 : -0.1
  parts.push({ geo: sph(0.11, 8, 6), color: coat, pos: hd, scale: [0.8, 0.85, 1.55], rot: [tilt, 0, 0] })
  const muz: V3 = graze ? [0, hd[1] - 0.14, hd[2] + 0.07] : [0, hd[1] - 0.03, hd[2] + 0.17]
  parts.push({ geo: sph(0.045, 6, 4), color: dark, pos: muz })
  for (const sx of [-1, 1]) {
    parts.push({ geo: cone(0.05, 0.16, 4), color: coat, pos: [sx * 0.09, hd[1] + (graze ? 0.06 : 0.1), hd[2] - (graze ? 0.04 : 0.05)], rot: [graze ? 0.9 : 0, 0, -sx * 0.9] })
    parts.push({ geo: sph(0.018, 4, 3), color: dark, pos: [sx * 0.07, hd[1] + (graze ? -0.02 : 0.03), hd[2] + (graze ? 0.03 : 0.06)] })
  }
  if (!graze) {
    // antlers: a curved main beam each side with three tines
    for (const sx of [-1, 1]) {
      const b0: V3 = [sx * 0.06, hd[1] + 0.1, hd[2] - 0.04], b1: V3 = [sx * 0.2, hd[1] + 0.3, hd[2] - 0.02], b2: V3 = [sx * 0.2, hd[1] + 0.38, hd[2] + 0.18]
      parts.push(stick(b0, b1, 0.022, 0.018, '#d8ccb4', 4))
      parts.push(stick(b1, b2, 0.018, 0.01, '#d8ccb4', 4))
      for (const t of [0.35, 0.7]) {
        const q: V3 = [b1[0] + (b2[0] - b1[0]) * t, b1[1] + (b2[1] - b1[1]) * t, b1[2] + (b2[2] - b1[2]) * t]
        parts.push(stick(q, [q[0] - sx * 0.02, q[1] + 0.14, q[2] - 0.01], 0.012, 0.006, '#d8ccb4', 3))
      }
    }
  }
  return buildProp(parts)
}

/** A section of split-rail fence, 3.2 m along x, half sunk in snow: two posts, two weathered rails. */
export function makeFence() {
  const parts: Part[] = []
  for (const x of [-1.5, 1.5]) parts.push(stick([x, -0.2, 0], [x, 1.15, 0], 0.08, 0.07, '#6e5c4c', 5))
  parts.push(stick([-1.62, 0.95, 0.04], [1.62, 1.0, 0.04], 0.06, 0.055, '#8b7b69', 5))
  parts.push(stick([-1.62, 0.52, 0.04], [1.62, 0.5, 0.04], 0.06, 0.055, '#7d6d5d', 5))
  parts.push({ geo: dome(1, 10, 3), color: C.snow, pos: [0, -0.05, 0.1], scale: [1.9, 0.32, 0.6] })
  return buildProp(parts)
}

/** A trail signpost: a weathered post with three arrow boards (the top one carries a label) and a snow cap. */
export function makeSignpost() {
  const parts: Part[] = [stick([0, -0.2, 0], [0, 2.75, 0], 0.07, 0.06, '#5a4a3e', 6), { geo: cone(0.12, 0.14, 6), color: C.snow, pos: [0, 2.82, 0] }]
  const arrow = (y: number, dir: number, len: number, col: string) => {
    const g = new THREE.Shape()
    g.moveTo(0, -0.13)
    g.lineTo(len - 0.2, -0.13)
    g.lineTo(len, 0)
    g.lineTo(len - 0.2, 0.13)
    g.lineTo(0, 0.13)
    g.closePath()
    const geo = new THREE.ExtrudeGeometry(g, { depth: 0.04, bevelEnabled: false }).translate(0.06, 0, -0.02)
    parts.push({ geo, color: col, pos: [0, y, 0.0], rot: [0, dir, 0] })
  }
  arrow(2.42, 0, 1.25, '#2f5f73')
  arrow(2.0, P - 0.5, 0.9, '#7a5a40')
  arrow(1.66, 0.6, 0.9, '#7a5a40')
  return buildProp(parts)
}

/** A grey heron standing on one leg: slate body, pale neck with a black stripe, black crest, yellow bill. Faces +Z. */
export function makeHeron() {
  const G = '#5f6b7a', WING = '#4a5462', NECK = '#d7dce2', BLACK = '#1d2126', LEG = '#b38a3c'
  return buildProp([
    stick([0, 0, 0], [0, 0.62, -0.02], 0.016, 0.014, LEG, 3),
    stick([0, 0.4, 0], [0.08, 0.55, -0.08], 0.014, 0.012, LEG, 3),
    { geo: sph(0.16, 8, 6), color: G, pos: [0, 0.78, -0.02], scale: [0.85, 0.9, 1.6], rot: [0.35, 0, 0] },
    { geo: box(0.02, 0.2, 0.42), color: WING, pos: [0.13, 0.8, -0.08], rot: [0.35, 0, 0] },
    { geo: box(0.02, 0.2, 0.42), color: WING, pos: [-0.13, 0.8, -0.08], rot: [0.35, 0, 0] },
    { geo: cone(0.07, 0.24, 4).rotateX(-P / 2 - 0.5), color: BLACK, pos: [0, 0.72, -0.3] },
    { geo: sph(0.05, 5, 4), color: BLACK, pos: [0.1, 0.92, 0.1], scale: [0.6, 1, 1.2] },
    { geo: sph(0.05, 5, 4), color: BLACK, pos: [-0.1, 0.92, 0.1], scale: [0.6, 1, 1.2] },
    stick([0, 0.85, 0.12], [0, 1.15, 0.18], 0.045, 0.035, NECK, 4),
    stick([0, 1.15, 0.18], [0, 1.32, 0.12], 0.035, 0.03, NECK, 4),
    stick([0, 0.88, 0.163], [0, 1.14, 0.218], 0.013, 0.012, BLACK, 3),
    { geo: sph(0.06, 6, 4), color: '#eef1f4', pos: [0, 1.35, 0.14], scale: [1, 0.9, 1.3] },
    { geo: box(0.125, 0.025, 0.09), color: BLACK, pos: [0, 1.375, 0.13] },
    stick([0, 1.37, 0.09], [0, 1.33, -0.14], 0.012, 0.004, BLACK, 3),
    { geo: cone(0.024, 0.22, 4).rotateX(P / 2), color: '#e8b53a', pos: [0, 1.34, 0.29] },
  ])
}

export type Props = Record<string, Prop>
