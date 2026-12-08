/**
 * The lake sector's one-off landmarks and vignettes, each merged into one prop (1–2 draws): the entrance log
 * arch, the Old Boathouse with its dock and canoe rack, the pond-hockey rink furniture, the skate post, the
 * Giant Erratic with its ladder and cairn, the rowboat frozen into Twin Pond A, the ice-house, the tarn
 * cabin, the creek footbridge, the beaver dam, the snowman fisherman and the clear window over the fish.
 */
import { useMemo } from 'react'
import * as THREE from 'three'
import { lakeById } from '../biomes/lake'
import { groundHeight } from '../../shape'
import { buildProp, glowMaterial, type Part, type Prop, propMaterial, propMaterialBare } from '../scatter'
import { roughen } from '../../materials'
import { box, cone, cyl, disc, dome, ico, rand, sph, stick, torus, type V3 } from './kit'
import { FISH_WINDOW, iceY, lakeUV, RINK } from './ice'
import { C, prism } from './props'
import type { Mark } from './layout'

const P = Math.PI
const B = (w: number, h: number, d: number, color: string, pos: V3, rot?: V3): Part => ({ geo: box(w, h, d), color, pos, rot })

// ---------------------------------------------------------------------------------------------------------
// builders (local frames: y = 0 at the ground / ice, +Z = the landmark's front)

/** The entrance arch: birch-log posts, a double crossbeam, the name board, icicles, two lanterns. */
function makeArch() {
  const R = rand(31)
  const parts: Part[] = []
  for (const sx of [-1, 1]) {
    const x = sx * 3.75
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * P * 2 + 0.4
      const bx = x + Math.cos(a) * 0.2, bz = Math.sin(a) * 0.2
      parts.push(stick([bx, -0.5, bz], [x + Math.cos(a) * 0.1, 6.1, Math.sin(a) * 0.1], 0.19, 0.15, C.birch, 7))
      for (let m = 0; m < 6; m++) {
        const y = 0.5 + m * 0.9 + R.range(-0.2, 0.2)
        const b = a + R.range(-0.8, 0.8)
        parts.push({ geo: new THREE.PlaneGeometry(0.2, 0.05), color: C.birchDark, pos: [bx + Math.cos(b) * 0.19, y, bz + Math.sin(b) * 0.19], rot: [0, P / 2 - b, 0] })
      }
    }
    // stones heaped at the foot of each post
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + sx
      parts.push({ geo: ico(0.3 + R.range(0, 0.15), 0), color: R.pick(['#a39d96', '#8f8b88', '#b8b0a6']), pos: [x + Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55], scale: [1.3, 0.7, 1] })
    }
    // a lantern hanging from a bracket on the inside of each post
    parts.push(B(0.6, 0.05, 0.05, C.iron, [x - sx * 0.3, 4.45, 0.32]))
    parts.push(stick([x - sx * 0.55, 4.45, 0.32], [x - sx * 0.55, 4.2, 0.32], 0.01, 0.01, C.iron, 3))
    parts.push({ geo: cone(0.16, 0.14, 4), color: '#2b2b30', pos: [x - sx * 0.55, 4.18, 0.32], rot: [0, P / 4, 0] })
    parts.push({ geo: box(0.16, 0.24, 0.16), color: C.glow, glow: true, intensity: 2.8, pos: [x - sx * 0.55, 3.98, 0.32] })
    parts.push(B(0.2, 0.04, 0.2, '#2b2b30', [x - sx * 0.55, 3.84, 0.32]))
  }
  parts.push(stick([-4.7, 5.95, 0], [4.7, 6.02, 0], 0.27, 0.24, C.birch, 8, false))
  parts.push(stick([-4.3, 5.18, -0.02], [4.3, 5.2, -0.02], 0.15, 0.15, '#7a5a40', 6, false))
  // the name board in front of the beams, with a pale frame
  parts.push(B(4.1, 0.78, 0.1, '#2f5f73', [0, 5.48, 0.2]))
  parts.push(B(4.25, 0.08, 0.13, '#dfe9ee', [0, 5.9, 0.2]))
  parts.push(B(4.25, 0.08, 0.13, '#dfe9ee', [0, 5.06, 0.2]))
  parts.push(B(0.08, 0.86, 0.13, '#dfe9ee', [-2.1, 5.48, 0.2]))
  parts.push(B(0.08, 0.86, 0.13, '#dfe9ee', [2.1, 5.48, 0.2]))
  // icicles under the lower beam (clearance stays above 4.5 m)
  for (let k = 0; k < 13; k++) {
    const x = -3.3 + k * 0.55 + R.range(-0.1, 0.1)
    if (Math.abs(x) < 2.2) continue
    const len = R.range(0.2, 0.55)
    parts.push({ geo: cone(0.05, len, 5), color: '#cdeef8', pos: [x, 5.03 - len / 2, -0.02], rot: [P, 0, 0] })
  }
  // crossed skis leaning on the right post, snowshoes on the left
  parts.push(B(0.09, 1.9, 0.03, '#c8382c', [3.25, 0.95, 0.45], [0.1, 0, 0.12]))
  parts.push(B(0.09, 1.9, 0.03, '#c8382c', [3.42, 0.95, 0.5], [0.1, 0, -0.08]))
  for (const dx of [-0.25, 0.1]) {
    parts.push({ geo: torus(0.24, 0.025, 3, 10).rotateX(0).scale(1, 1.8, 1), color: '#7a5a40', pos: [-3.3 + dx, 0.5, 0.42], rot: [-0.15, 0, 0.15] })
    parts.push(B(0.36, 0.6, 0.012, '#c9b48a', [-3.3 + dx, 0.5, 0.42], [-0.15, 0, 0.15]))
  }
  return buildProp(parts)
}

/** The Old Boathouse (origin at its floor centre, +Z out over the lake) with stilts and its dock. */
function makeBoathouse() {
  const parts: Part[] = []
  const wall = C.oldWood, batten = '#6f6254', trim = '#e8e0d0'
  const W = 6, D = 8, H = 3.2
  // stilts and floor
  for (const sx of [-1, 1]) for (const z of [-3.5, -1.2, 1.2, 3.5]) parts.push({ geo: cyl(0.14, 0.15, 2.4, 6), color: '#5e5246', pos: [sx * 2.8, -1.2, z] })
  parts.push(B(W + 0.2, 0.2, D + 0.2, '#6a5c4e', [0, -0.1, 0]))
  // walls; the front has a boat door
  parts.push(B(W, H, 0.18, wall, [0, H / 2, -D / 2]))
  parts.push(B(0.18, H, D, wall, [-W / 2, H / 2, 0]))
  parts.push(B(0.18, H, D, wall, [W / 2, H / 2, 0]))
  parts.push(B(1.3, H, 0.18, wall, [-2.35, H / 2, D / 2]))
  parts.push(B(1.3, H, 0.18, wall, [2.35, H / 2, D / 2]))
  parts.push(B(3.4, 0.7, 0.18, wall, [0, H - 0.35, D / 2]))
  parts.push(B(3.4, 2.5, 0.1, '#2a2522', [0, 1.25, D / 2 - 0.5]))
  // one door leaf swung open, the other shut
  parts.push(B(1.7, 2.45, 0.08, '#5e4c40', [-0.85, 1.25, D / 2 + 0.06]))
  parts.push(B(1.5, 0.08, 0.04, trim, [-0.85, 1.9, D / 2 + 0.11]))
  parts.push(B(1.5, 0.08, 0.04, trim, [-0.85, 0.6, D / 2 + 0.11]))
  parts.push(B(1.7, 2.45, 0.08, '#5e4c40', [1.75 + 0.05, 1.25, D / 2 + 0.85], [0, -1.35, 0]))
  // board-and-batten
  for (let k = 0; k < 10; k++) {
    const z = -D / 2 + 0.4 + k * 0.8
    parts.push(B(0.05, H, 0.07, batten, [-W / 2 - 0.1, H / 2, z]))
    parts.push(B(0.05, H, 0.07, batten, [W / 2 + 0.1, H / 2, z]))
  }
  for (let k = 0; k < 8; k++) parts.push(B(0.07, H, 0.05, batten, [-W / 2 + 0.35 + k * 0.76, H / 2, -D / 2 - 0.1]))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B(0.16, H, 0.16, trim, [sx * (W / 2 + 0.02), H / 2, sz * (D / 2 + 0.02)]))
  // gables and roof (ridge along z)
  const h = 1.7
  for (const sz of [-1, 1]) parts.push({ geo: prism(0.16, h, W), color: wall, pos: [0, H, sz * (D / 2)], rot: [0, P / 2, 0] })
  const a = Math.atan2(h, W / 2)
  const sw = Math.hypot(W / 2 + 0.45, h + 0.45 * Math.tan(a))
  for (const sx of [-1, 1]) parts.push(B(sw, 0.16, D + 1.0, '#4a4048', [sx * (W / 4 + 0.22), H + h / 2 - 0.12, 0], [0, 0, -sx * a]))
  parts.push(B(0.22, 0.2, D + 1.0, '#3e363c', [0, H + h + 0.02, 0]))
  // the loft window glows, a lantern by the door, a stovepipe
  parts.push({ geo: disc(0.42, 12).rotateX(P / 2), color: '#ffcf8a', glow: true, intensity: 2.2, pos: [0, H + 0.62, D / 2 + 0.1] })
  parts.push({ geo: torus(0.45, 0.06, 3, 12), color: trim, pos: [0, H + 0.62, D / 2 + 0.12] })
  parts.push(B(0.06, 0.06, 0.4, C.iron, [2.0, 2.45, D / 2 + 0.25]))
  parts.push({ geo: box(0.17, 0.26, 0.17), color: C.glow, glow: true, intensity: 2.7, pos: [2.0, 2.22, D / 2 + 0.42] })
  parts.push({ geo: cone(0.15, 0.14, 4), color: '#2b2b30', pos: [2.0, 2.42, D / 2 + 0.42], rot: [0, P / 4, 0] })
  parts.push({ geo: box(0.03, 0.5, 0.7), color: '#ffcf8a', glow: true, intensity: 2.0, pos: [W / 2 + 0.11, 1.9, 1.2] })
  parts.push({ geo: box(0.03, 0.5, 0.7), color: '#ffcf8a', glow: true, intensity: 2.0, pos: [-W / 2 - 0.11, 1.9, -1.0] })
  for (const sx of [-1, 1]) parts.push(B(0.06, 0.62, 0.82, trim, [sx * (W / 2 + 0.1), 1.9, sx > 0 ? 1.2 : -1.0]))
  parts.push({ geo: cyl(0.08, 0.08, 2.4, 6), color: '#2f3036', pos: [1.6, H + 1.6, -2.2] })
  parts.push({ geo: cone(0.18, 0.16, 6), color: '#2f3036', pos: [1.6, H + 2.85, -2.2] })
  // the dock out over the ice (deck flush with the floor; the ice is 0.55 m below)
  parts.push(B(2.2, 0.12, 6.2, C.oldWood, [0, -0.06, 7.1]))
  for (let k = 0; k < 6; k++) parts.push(B(2.2, 0.012, 0.03, '#5a4c40', [0, 0.005, 4.6 + k]))
  for (const sx of [-1.05, 1.05]) {
    parts.push(B(0.09, 0.16, 6.2, '#6f6254', [sx, -0.18, 7.1]))
    for (const z of [5.0, 7.2, 9.6]) parts.push({ geo: cyl(0.1, 0.11, 1.6, 6), color: '#6a5e52', pos: [sx, -0.35, z] })
  }
  parts.push({ geo: torus(0.3, 0.06, 4, 10).rotateX(P / 2), color: '#d43a2c', pos: [1.3, 0.55, 9.2], rot: [0, 0, P / 2] })
  parts.push(B(0.6, 0.35, 0.45, '#8a5a3a', [-0.5, 0.17, 9.2], [0, 0.3, 0]))
  return buildProp(parts)
}

/** A canoe rack with two upturned canoes, an upturned rowboat propped beside it, paddles. */
function makeCanoes() {
  const parts: Part[] = []
  for (const x of [-1.4, 1.4]) {
    parts.push(stick([x, -0.1, -0.5], [x, 1.55, 0], 0.05, 0.04, C.darkWood, 4))
    parts.push(stick([x, -0.1, 0.5], [x, 1.55, 0], 0.05, 0.04, C.darkWood, 4))
  }
  parts.push(stick([-1.6, 0.72, 0], [1.6, 0.72, 0], 0.04, 0.04, C.wood, 5))
  parts.push(stick([-1.6, 1.4, 0], [1.6, 1.4, 0], 0.04, 0.04, C.wood, 5))
  const hull = () => new THREE.SphereGeometry(1, 12, 4, 0, P * 2, 0, P / 2)
  parts.push({ geo: hull(), color: '#b5483a', pos: [0, 0.76, 0], scale: [2.4, 0.3, 0.42], rot: [0, 0, 0] })
  parts.push({ geo: hull(), color: '#3f8f8c', pos: [0, 1.44, 0], scale: [2.3, 0.28, 0.4] })
  parts.push({ geo: hull(), color: '#d1a23c', pos: [0, 0.18, 2.1], scale: [1.9, 0.46, 0.76], rot: [0.12, 0.3, 0] })
  parts.push({ geo: cyl(0.12, 0.12, 1.6, 6).rotateZ(P / 2), color: C.birch, pos: [0.4, 0.1, 1.6], rot: [0, 0.3, 0] })
  for (const dx of [-0.25, 0.15]) {
    parts.push(stick([2.0 + dx, 0, -0.6], [2.2 + dx, 1.5, -0.25], 0.025, 0.025, C.wood, 4))
    parts.push({ geo: box(0.16, 0.45, 0.03), color: C.wood, pos: [2.0 + dx, 0.2, -0.6], rot: [0.23, 0, -0.13] })
  }
  return buildProp(parts)
}

/** Pond-hockey furniture: snowbank boards with an entry gap, two goals, sticks, a puck, snow piles. */
function makeRink() {
  const R = rand(41)
  const parts: Part[] = []
  const L = RINK.len, W = RINK.wid
  const bank = (x: number, z: number, len: number, alongZ: boolean) =>
    parts.push({ geo: dome(1, 14, 5), color: C.snow, pos: [x, -0.05, z], scale: alongZ ? [0.8, 0.5, len / 2] : [len / 2, 0.5, 0.8] })
  for (const sx of [-1, 1])
    for (let k = 0; k < 6; k++) {
      const z = -L / 2 + 1.75 + k * 3.5
      if (sx < 0 && Math.abs(z) < 2) continue // entry gap on the shore side
      bank(sx * (W / 2 + 0.7), z, 3.9, true)
    }
  for (const sz of [-1, 1]) for (let k = 0; k < 3; k++) bank(-W / 2 + 1.75 + k * 3.5, sz * (L / 2 + 0.7), 3.9, false)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geo: dome(1, 14, 5), color: C.snow, pos: [sx * (W / 2 + 1.1), -0.1, sz * (L / 2 + 1.1)], scale: [1.5, 0.75, 1.35] })
  // goals: red pipe frames with white mesh, mouths facing centre ice
  for (const sz of [-1, 1]) {
    const z = sz * (L / 2 - 1.1)
    const back = z + sz * 0.75
    for (const sx of [-0.9, 0.9]) {
      parts.push(B(0.07, 1.2, 0.07, '#d03a2e', [sx, 0.6, z]))
      parts.push(stick([sx, 1.2, z], [sx, 0.05, back], 0.035, 0.035, '#d03a2e', 4))
      for (const f of [P / 2, -P / 2]) parts.push({ geo: new THREE.PlaneGeometry(1.4, 1.2), color: '#f4f4f0', pos: [sx, 0.55, (z + back) / 2], rot: [0, f, 0], scale: [0.55, 1, 1] })
    }
    parts.push(B(1.87, 0.07, 0.07, '#d03a2e', [0, 1.2, z]))
    parts.push(B(1.87, 0.07, 0.07, '#d03a2e', [0, 0.04, back]))
    for (const f of [0, P]) parts.push({ geo: new THREE.PlaneGeometry(1.8, 1.45), color: '#f4f4f0', pos: [0, 0.6, (z + back) / 2], rot: [Math.atan2(0.75, 1.2) * -sz, (sz > 0 ? P : 0) + f, 0] })
  }
  // sticks, a puck, a pair of boots by the bank
  for (let k = 0; k < 4; k++) {
    const x = R.range(-3, 3), z = R.range(-6, 6), a = R.r() * P * 2
    parts.push({ geo: box(0.05, 0.03, 1.45), color: k % 2 ? '#c99a5a' : '#2b2b30', pos: [x, 0.03, z], rot: [0, a, 0] })
    parts.push({ geo: box(0.07, 0.03, 0.32), color: '#2b2b30', pos: [x + Math.sin(a) * 0.72 + Math.cos(a) * 0.13, 0.03, z + Math.cos(a) * 0.72 - Math.sin(a) * 0.13], rot: [0, a + P / 2, 0] })
  }
  parts.push({ geo: cyl(0.075, 0.075, 0.05, 10), color: '#1a1a1e', pos: [0.8, 0.03, 2.2] })
  for (let k = 0; k < 2; k++) parts.push({ geo: cyl(0.075, 0.075, 0.05, 10), color: '#1a1a1e', pos: [W / 2 + 0.4, 0.05 + k * 0.05, -3.2], rot: [0, 0, 0.1] })
  return buildProp(parts)
}

/** Skates hanging on a post by a bench (origin on the ground, the bench faces +Z). */
function makeSkatePost() {
  const parts: Part[] = [
    B(0.08, 0.46, 0.44, C.darkWood, [-0.78, 0.23, 0]),
    B(0.08, 0.46, 0.44, C.darkWood, [0.78, 0.23, 0]),
    B(1.8, 0.06, 0.2, C.wood, [0, 0.48, 0.11]),
    B(1.8, 0.06, 0.2, C.wood, [0, 0.48, -0.11]),
    B(0.07, 0.5, 0.07, C.darkWood, [-0.78, 0.72, -0.21], [-0.12, 0, 0]),
    B(0.07, 0.5, 0.07, C.darkWood, [0.78, 0.72, -0.21], [-0.12, 0, 0]),
    B(1.8, 0.22, 0.05, C.wood, [0, 0.82, -0.24], [-0.12, 0, 0]),
    B(0.13, 2.0, 0.13, C.darkWood, [1.45, 0.95, -0.1]),
    B(1.0, 0.08, 0.08, C.darkWood, [1.45, 1.86, -0.1]),
  ]
  const skate = (x: number, y: number, z: number, col: string, a: number) => {
    parts.push(B(0.1, 0.22, 0.24, col, [x, y, z], [a, 0, 0]))
    parts.push(B(0.012, 0.03, 0.3, '#c8ccd4', [x, y - 0.14, z + 0.02], [a, 0, 0]))
  }
  for (const [dx, col] of [[-0.3, '#f4efe4'], [0.3, '#2b2b30']] as const) {
    const x = 1.45 + dx
    parts.push(stick([x, 1.83, -0.1], [x - 0.06, 1.38, -0.04], 0.006, 0.006, '#e8e0d0', 3))
    parts.push(stick([x, 1.83, -0.1], [x + 0.06, 1.42, -0.06], 0.006, 0.006, '#e8e0d0', 3))
    skate(x - 0.06, 1.25, -0.03, col, 0.15)
    skate(x + 0.07, 1.3, -0.05, col, -0.1)
  }
  // a pair of skates and a thermos on the bench, a mitten
  skate(-0.4, 0.62, 0.05, '#c8382c', 0)
  skate(-0.22, 0.62, 0.0, '#c8382c', 0)
  parts.push({ geo: cyl(0.07, 0.07, 0.3, 8), color: '#3f6f8f', pos: [0.4, 0.66, 0.05] })
  parts.push({ geo: sph(0.08, 6, 4), color: '#c8382c', pos: [0.15, 0.53, 0.1], scale: [1.2, 0.5, 1.5] })
  return buildProp(parts)
}

/**
 * The Giant Erratic: a 12 m glacial block of granite, faceted and fractured (one sheared face), a flat-ish top
 * under a thick snow cap with a cairn and a pennant, and a wooden ladder up the side that faces the path
 * (local +X; the layout turns it). Origin on the ground at its centre; the base is sunk 1.7 m.
 */
function makeGiantErratic() {
  const R = rand(51)
  const SX = 7.4, SY = 8.4, SZ = 6.6, T = 4.18 // the flat bottom (unit y −0.7) lands at y −1.7
  const rough = roughen(ico(1, 2), 0.3, 1.3, 17)
  const g = rough.toNonIndexed()
  g.deleteAttribute('normal')
  const pa = g.attributes.position
  for (let i = 0; i < pa.count; i++) {
    let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i)
    if (y < 0) {
      // a blocky footing: the lower half flares out instead of rounding under (no gap on the downhill side)
      const k = 1 + 0.55 * Math.min(1, -y / 0.7)
      x *= k
      z *= k
    }
    y = Math.max(-0.7, y)
    if (y > 0.5) y = 0.5 + (y - 0.5) * 0.28 // a rough table top
    if (z > 0.58) z = 0.58 + (z - 0.58) * 0.12 + (y - 0.1) * 0.06 // the sheared face (local +Z)
    pa.setXYZ(i, x * SX, y * SY + T, z * SZ)
  }
  g.computeVertexNormals() // non-indexed: flat facets
  const parts: Part[] = [{ geo: g, color: '#a49d94' }]
  // measure the rock: the summit table, and the +X face where the ladder leans
  let summit = 0, face = 0
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i)
    if (x * x + z * z < 9) summit = Math.max(summit, y)
    if (Math.abs(y - 7.6) < 1.2 && Math.abs(z) < 1.4) face = Math.max(face, x)
  }
  // a fallen slab leaning on its foot, and two smaller blocks split off it
  parts.push({ geo: roughen(ico(1, 1), 0.22, 2, 4).toNonIndexed(), color: '#9d978f', pos: [-6.4, 0.6, 3.4], scale: [2.4, 1.5, 2.0], rot: [0.2, 0.7, 0.3] })
  parts.push({ geo: roughen(ico(1, 1), 0.25, 2.2, 8).toNonIndexed(), color: '#aaa39a', pos: [3.2, 0.2, 6.3], scale: [1.5, 1.1, 1.3], rot: [0, 1.2, 0.2] })
  parts.push({ geo: roughen(ico(1, 0), 0.2, 2.2, 9).toNonIndexed(), color: '#b1aaa0', pos: [-2.6, 0.1, -6.6], scale: [1.2, 0.8, 1.0] })
  // the thick snow cap on the table top, overhanging a little, and a snow apron round the foot
  const cap = roughen(dome(1, 12, 4), 0.1, 2.3, 11)
  parts.push({ geo: cap, color: '#f6f8fb', pos: [0.1, summit - 0.35, -0.1], scale: [SX * 0.8, 1.15, SZ * 0.78] })
  parts.push({ geo: dome(1, 14, 3), color: '#f4f6fa', pos: [0, -0.35, 0], scale: [SX * 1.32, 0.9, SZ * 1.34] })
  // cairn on the summit
  let y = summit + 0.55
  ;[0.62, 0.5, 0.4, 0.3, 0.22].forEach((s, i) => {
    parts.push({ geo: ico(1, 0), color: R.pick(['#a7a19a', '#8f8a86', '#b5ada3', '#9a958d']), pos: [0.6 + (i % 2 ? 0.05 : -0.05), y, -0.8], scale: [s * 1.2, s * 0.6, s], rot: [0, i * 1.3, 0] })
    y += s * 0.95
  })
  // the ladder leaning on the side that faces the path
  const top: V3 = [face - 0.15, 7.6, 0], base: V3 = [face + 2.2, -0.1, 0.3]
  for (const dz of [-0.3, 0.3]) parts.push(stick([base[0], base[1], base[2] + dz], [top[0], top[1], top[2] + dz], 0.05, 0.045, '#8a6a4a', 5))
  for (let k = 1; k < 19; k++) {
    const t = k / 19
    const p: V3 = [base[0] + (top[0] - base[0]) * t, base[1] + (top[1] - base[1]) * t, base[2] + (top[2] - base[2]) * t]
    parts.push(stick([p[0], p[1], p[2] - 0.32], [p[0], p[1], p[2] + 0.32], 0.028, 0.028, '#a07a50', 4))
  }
  // a rope from the ladder top to the summit, and a pennant on a pole by the cairn
  parts.push(stick(top, [face - 2.4, summit + 0.4, 0.2], 0.02, 0.02, '#c9b48a', 3))
  parts.push(stick([-0.6, summit + 0.3, 0.5], [-0.6, summit + 3.2, 0.5], 0.035, 0.028, '#5a4a3e', 4))
  const flag = [0, 0, 0, 0, -0.5, 0, 0.95, -0.22, 0, 0, 0, 0, 0.95, -0.22, 0, 0, -0.5, 0]
  const fg = new THREE.BufferGeometry()
  fg.setAttribute('position', new THREE.Float32BufferAttribute(flag, 3))
  parts.push({ geo: fg, color: '#c8382c', pos: [-0.6, summit + 3.15, 0.5] })
  return buildProp(parts)
}

/** A rowboat frozen into the ice, oars shipped, half full of snow. */
function makeRowboat() {
  const hull = new THREE.SphereGeometry(1, 12, 5, 0, P * 2, P / 2, P / 2)
  return buildProp([
    { geo: hull, color: '#4f7a6a', pos: [0, 0.28, 0], scale: [0.78, 0.5, 1.95] },
    { geo: torus(1, 0.035, 3, 16).rotateX(P / 2), color: '#e8e0d0', pos: [0, 0.29, 0], scale: [0.78, 1, 1.95] },
    { geo: dome(1, 12, 3), color: C.snow, pos: [0, 0.12, 0], scale: [0.72, 0.2, 1.8] },
    B(1.4, 0.06, 0.26, '#8a6a4a', [0, 0.26, 0.5]),
    B(1.2, 0.06, 0.24, '#8a6a4a', [0, 0.26, -0.7]),
    stick([-0.7, 0.32, -0.3], [0.9, 0.36, 1.2], 0.03, 0.03, '#a07a50', 4),
    stick([0.7, 0.32, -0.4], [-0.6, 0.34, 1.4], 0.03, 0.03, '#a07a50', 4),
  ])
}

/** The ice-house: tall faded-red barn with big doors, a loft hatch, a chute and a sawdust heap. */
function makeIceHouse() {
  const parts: Part[] = []
  const W = 5.2, D = 6.2, H = 4.2, red = '#9a4a3a', trim = '#efe6d6'
  parts.push(B(W, H + 0.5, D, red, [0, (H - 0.5) / 2, 0]))
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(B(0.18, H + 0.5, 0.18, trim, [sx * (W / 2 + 0.02), (H - 0.5) / 2, sz * (D / 2 + 0.02)]))
  for (const sz of [-1, 1]) parts.push({ geo: prism(0.12, 1.9, W), color: red, pos: [0, H, sz * (D / 2 - 0.05)], rot: [0, P / 2, 0] })
  const a = Math.atan2(1.9, W / 2)
  const sw = Math.hypot(W / 2 + 0.4, 1.9 + 0.4 * Math.tan(a))
  for (const sx of [-1, 1]) parts.push(B(sw, 0.16, D + 0.8, '#4a4048', [sx * (W / 4 + 0.2), H + 0.95 - 0.1, 0], [0, 0, -sx * a]))
  // big doors with white X braces, a loft hatch above
  for (const sx of [-1, 1]) {
    parts.push(B(1.25, 2.9, 0.08, '#6e3a30', [sx * 0.64, 1.45, D / 2 + 0.05]))
    parts.push(B(0.1, 3.1, 0.04, trim, [sx * 0.64, 1.45, D / 2 + 0.1], [0, 0, sx * 0.4]))
    parts.push(B(0.1, 3.1, 0.04, trim, [sx * 0.64, 1.45, D / 2 + 0.1], [0, 0, -sx * 0.4]))
  }
  parts.push(B(2.7, 0.12, 0.1, trim, [0, 2.95, D / 2 + 0.08]))
  parts.push(B(1.1, 1.0, 0.08, '#6e3a30', [0, H + 0.55, D / 2 + 0.02]))
  parts.push(B(1.25, 0.1, 0.1, trim, [0, H + 1.1, D / 2 + 0.06]))
  parts.push(B(0.16, 0.16, 1.2, C.darkWood, [0, H + 1.25, D / 2 + 0.5]))
  parts.push(stick([0, H + 1.2, D / 2 + 1.05], [0, H - 0.4, D / 2 + 1.05], 0.01, 0.01, '#c9b48a', 3))
  parts.push({ geo: torus(0.12, 0.025, 3, 8), color: C.iron, pos: [0, H - 0.5, D / 2 + 1.05] })
  // a plank chute from the doors down to the ground, the sawdust heap by the side wall
  parts.push(B(1.3, 0.08, 2.6, '#8a6a4a', [0, 0.32, D / 2 + 1.3], [0.24, 0, 0]))
  for (const sx of [-0.62, 0.62]) parts.push(B(0.08, 0.22, 2.6, '#6e5444', [sx, 0.42, D / 2 + 1.3], [0.24, 0, 0]))
  parts.push({ geo: dome(1, 10, 4), color: '#c9a560', pos: [W / 2 + 1.0, -0.15, -1.2], scale: [1.4, 1.0, 1.9] })
  parts.push(B(0.05, 1.3, 0.05, C.wood, [W / 2 + 0.6, 0.6, 0.2], [0, 0, -0.25]))
  parts.push(B(0.35, 0.05, 0.3, '#6e5444', [W / 2 + 0.75, 0.05, 0.4]))
  return buildProp(parts)
}

/** A small log cabin on the tarn shore: notched corners, a stone chimney, lit windows, a porch, firewood. */
function makeCabin() {
  const parts: Part[] = []
  const W = 5.6, D = 4.6, H = 2.7, log = '#7a5a40', dark = '#4e3a2a'
  parts.push(B(W, H + 0.3, D, log, [0, (H - 0.3) / 2, 0]))
  for (let k = 0; k < 8; k++) {
    const y = 0.25 + k * 0.33
    parts.push(B(W + 0.02, 0.05, 0.03, dark, [0, y, D / 2 + 0.01]))
    parts.push(B(W + 0.02, 0.05, 0.03, dark, [0, y, -D / 2 - 0.01]))
    parts.push(B(0.03, 0.05, D + 0.02, dark, [W / 2 + 0.01, y, 0]))
    parts.push(B(0.03, 0.05, D + 0.02, dark, [-W / 2 - 0.01, y, 0]))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geo: cyl(0.16, 0.16, 0.5, 7).rotateZ(P / 2), color: k % 2 ? '#9a7a58' : '#8a6a4c', pos: [sx * (W / 2 + 0.1), y + 0.1, sz * (D / 2 - 0.1)], rot: [0, k % 2 ? P / 2 : 0, 0] })
  }
  for (const sx of [-1, 1]) parts.push({ geo: prism(0.12, 1.5, D), color: log, pos: [sx * (W / 2 - 0.05), H, 0] })
  const ta = 1.5 / (D / 2), a = Math.atan(ta)
  for (const sz of [-1, 1]) {
    const ov = sz > 0 ? 1.45 : 0.5
    const len = Math.hypot(D / 2 + ov, 1.5 + ov * ta)
    parts.push(B(W + 1.0, 0.16, len, '#4a3a32', [0, (2 * H + 1.5 - ov * ta) / 2 + 0.08, (sz * (D / 2 + ov)) / 2], [-sz * a, 0, 0]))
  }
  // door, lit windows, porch posts, a bench
  parts.push(B(0.95, 1.9, 0.08, '#5a3a2a', [-0.9, 0.95, D / 2 + 0.05]))
  parts.push({ geo: box(0.8, 0.6, 0.04), color: '#ffcf8a', glow: true, intensity: 2.4, pos: [1.1, 1.45, D / 2 + 0.05] })
  parts.push({ geo: box(0.04, 0.55, 0.7), color: '#ffcf8a', glow: true, intensity: 2.2, pos: [-W / 2 - 0.05, 1.45, 0.4] })
  parts.push(B(0.92, 0.08, 0.12, '#e8e0d0', [1.1, 1.13, D / 2 + 0.08]))
  parts.push(B(0.06, 0.66, 0.06, '#e8e0d0', [1.1, 1.45, D / 2 + 0.08]))
  const porchH = H - 1.2 * ta
  for (const sx of [-2.5, 2.5]) parts.push({ geo: cyl(0.09, 0.1, porchH + 0.1, 6), color: '#8a6a4c', pos: [sx, (porchH + 0.1) / 2 - 0.05, D / 2 + 1.2] })
  parts.push(B(W, 0.12, 1.4, '#6e5444', [0, 0.06, D / 2 + 0.7]))
  parts.push(B(1.4, 0.06, 0.36, C.wood, [1.6, 0.48, D / 2 + 0.3]))
  parts.push(B(0.06, 0.42, 0.3, C.darkWood, [1.0, 0.27, D / 2 + 0.3]))
  parts.push(B(0.06, 0.42, 0.3, C.darkWood, [2.2, 0.27, D / 2 + 0.3]))
  // the stone chimney on the side wall
  for (let k = 0; k < 9; k++) parts.push({ geo: box(0.85 - k * 0.03, 0.62, 0.85 - k * 0.03), color: k % 2 ? '#8f8a86' : '#a7a19a', pos: [W / 2 + 0.45, 0.31 + k * 0.6, -1.2], rot: [0, k * 0.15, 0] })
  // firewood stacked against the back wall
  parts.push(B(2.6, 1.1, 0.6, '#8a6040', [-0.8, 0.55, -D / 2 - 0.35]))
  for (let k = 0; k < 12; k++) parts.push({ geo: disc(0.1, 6).rotateX(P / 2), color: '#c9a070', pos: [-1.95 + (k % 6) * 0.45, 0.3 + Math.floor(k / 6) * 0.5, -D / 2 - 0.66] })
  // snowshoes by the door
  parts.push({ geo: torus(0.22, 0.025, 3, 10).scale(1, 1.8, 1), color: '#7a5a40', pos: [-1.7, 0.45, D / 2 + 0.12], rot: [-0.1, 0, 0.1] })
  return buildProp(parts)
}

/** A little arched plank footbridge with rails (origin mid-span; length along z). */
function makeFootbridge() {
  const parts: Part[] = []
  const arch = (z: number) => 0.12 + 0.36 * Math.cos((z / 3.4) * (P / 2))
  for (let k = 0; k < 10; k++) {
    const z = -3.15 + k * 0.7
    const dy = (arch(z + 0.1) - arch(z - 0.1)) / 0.2
    parts.push(B(1.6, 0.08, 0.66, k % 2 ? '#8a6a4a' : '#7a5c40', [0, arch(z), z], [-Math.atan(dy), 0, 0]))
  }
  for (const sx of [-0.85, 0.85]) {
    const pts: V3[] = []
    for (let k = 0; k <= 4; k++) {
      const z = -3.2 + k * 1.6
      pts.push([sx, arch(z) + 0.85, z])
      parts.push(stick([sx, arch(z) - 0.9, z], [sx, arch(z) + 0.9, z], 0.06, 0.05, '#6e5444', 5))
    }
    for (let k = 0; k < 4; k++) parts.push(stick(pts[k], pts[k + 1], 0.04, 0.04, '#8a6a4a', 4))
    parts.push(stick([sx * 0.7, arch(-3.4) - 0.1, -3.4], [sx * 0.7, arch(0) - 0.08, 0], 0.07, 0.07, '#5e4c40', 4))
    parts.push(stick([sx * 0.7, arch(0) - 0.08, 0], [sx * 0.7, arch(3.4) - 0.1, 3.4], 0.07, 0.07, '#5e4c40', 4))
  }
  return buildProp(parts)
}

/** The snowman fisherman: knitted hat, scarf, a rod bent over the hole, a bucket with a fish tail. */
function makeSnowman() {
  const W = C.snow
  const parts: Part[] = [
    { geo: sph(0.56, 12, 9), color: W, pos: [0, 0.48, 0] },
    { geo: sph(0.41, 12, 9), color: W, pos: [0, 1.2, 0] },
    { geo: sph(0.29, 12, 9), color: W, pos: [0, 1.76, 0] },
    { geo: cone(0.05, 0.26, 6).rotateX(P / 2), color: '#f08a24', pos: [0, 1.75, 0.38] },
    { geo: torus(0.27, 0.07, 4, 12).rotateX(P / 2), color: '#c8382c', pos: [0, 1.52, 0] },
    B(0.14, 0.42, 0.05, '#c8382c', [0.18, 1.3, 0.3], [0.2, 0, 0.15]),
    { geo: dome(0.28, 10, 4), color: '#3f8f8c', pos: [0, 1.9, 0], scale: [1, 1.1, 1] },
    { geo: torus(0.27, 0.05, 4, 12).rotateX(P / 2), color: '#f4efe4', pos: [0, 1.92, 0] },
    { geo: sph(0.08, 6, 4), color: '#f4efe4', pos: [0, 2.24, 0] },
  ]
  for (const sx of [-0.1, 0.1]) parts.push({ geo: sph(0.03, 4, 3), color: '#222228', pos: [sx, 1.83, 0.26] })
  for (let k = 0; k < 3; k++) parts.push({ geo: sph(0.035, 4, 3), color: '#222228', pos: [0, 1.06 + k * 0.17, 0.4 - Math.abs(k - 1) * 0.02] })
  // stick arms: the right holds the rod out over the hole (+Z, 1.6 m away)
  parts.push(stick([-0.35, 1.25, 0], [-0.85, 1.55, 0.1], 0.025, 0.012, '#5e4c48', 4))
  parts.push(stick([-0.8, 1.5, 0.1], [-0.95, 1.7, 0.02], 0.012, 0.008, '#5e4c48', 3))
  parts.push(stick([0.35, 1.22, 0.08], [0.55, 1.12, 0.45], 0.025, 0.014, '#5e4c48', 4))
  parts.push(stick([0.5, 1.05, 0.25], [0.35, 1.9, 1.35], 0.02, 0.008, '#2b2b30', 4))
  parts.push(stick([0.35, 1.9, 1.35], [0.12, 0.05, 1.62], 0.003, 0.003, '#e8e8e8', 3))
  parts.push({ geo: cyl(0.04, 0.04, 0.08, 6).rotateZ(P / 2), color: '#c8382c', pos: [0.5, 1.08, 0.32] })
  // the bucket with a fish tail sticking out
  parts.push({ geo: cyl(0.2, 0.16, 0.36, 10), color: '#5a6a7a', pos: [0.75, 0.18, 0.4] })
  parts.push({ geo: cone(0.09, 0.16, 3), color: '#9aa6b2', pos: [0.75, 0.44, 0.4], scale: [1, 1, 0.3], rot: [0, 0, 0.3] })
  return buildProp(parts)
}

/** The beaver dam: a low curve of sticks and mud along Mirror Pond's far shore (world coordinates). */
function makeDam() {
  const L = lakeById('mirror')
  const R = rand(61)
  const parts: Part[] = []
  for (let k = 0; k <= 12; k++) {
    const th = 0.72 + k * 0.088
    const e = 1 + L.w[0] * Math.sin(3 * th + L.w[1]) + L.w[2] * Math.sin(5 * th + L.w[3]) + L.w[4] * Math.sin(2 * th + L.w[5])
    const [x, z] = lakeUV(L, Math.cos(th) * L.a * e * 0.96, Math.sin(th) * L.b * e * 0.96)
    const y = Math.max(iceY(L), groundHeight(x, z)) - 0.08
    parts.push({ geo: dome(0.8, 8, 3), color: '#6e5442', pos: [x, y, z], scale: [1.2, 0.55, 0.9], rot: [0, -th, 0] })
    parts.push({ geo: dome(0.5, 7, 3), color: '#f2f4f8', pos: [x + R.range(-0.2, 0.2), y + 0.3, z + R.range(-0.2, 0.2)], scale: [1.1, 0.35, 0.8], rot: [0, -th, 0] })
    // sticks poking up and out of the mud at all angles
    for (let s = 0; s < 2; s++) {
      const a = R.r() * P * 2, len = R.range(1.3, 2.2), el = R.range(0.35, 0.8)
      const c: V3 = [x + R.range(-0.3, 0.3), y + 0.15, z + R.range(-0.3, 0.3)]
      parts.push(stick(c, [c[0] + Math.cos(a) * Math.cos(el) * len, c[1] + Math.sin(el) * len, c[2] + Math.sin(a) * Math.cos(el) * len], 0.045, 0.02, R.pick(['#5a4232', '#7a5a40', '#8a6a4c']), 4))
    }
    for (let s = 0; s < 4; s++) {
      const a = R.r() * P * 2, len = R.range(0.8, 1.6)
      const c: V3 = [x + R.range(-0.4, 0.4), y + R.range(0.15, 0.45), z + R.range(-0.4, 0.4)]
      const d: V3 = [Math.cos(a) * len * 0.5, R.range(-0.15, 0.25), Math.sin(a) * len * 0.5]
      parts.push(stick([c[0] - d[0], c[1] - d[1], c[2] - d[2]], [c[0] + d[0], c[1] + d[1], c[2] + d[2]], 0.04, 0.03, R.pick(['#5a4232', '#7a5a40', '#8a6a4c', '#4a3628']), 4))
    }
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------

let _window: THREE.MeshStandardMaterial | null = null
function windowMaterial() {
  if (!_window) {
    _window = new THREE.MeshStandardMaterial({ color: '#d9f3fb', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.12, depthWrite: false, envMapIntensity: 0.35 })
    _window.polygonOffset = true
    _window.polygonOffsetFactor = -8
    _window.polygonOffsetUnits = -24
  }
  return _window
}

/** A placed prop; its glow part is named `<name>~glow` so the ground check judges only the solid part. */
function LMesh({ prop, position, rotation, castShadow = true, snow = true, name }: { prop: Prop; position?: V3; rotation?: V3; castShadow?: boolean; snow?: boolean; name: string }) {
  return (
    <group position={position} rotation={rotation} name={name}>
      {prop.solid && <mesh geometry={prop.solid} material={snow ? propMaterial() : propMaterialBare()} castShadow={castShadow} receiveShadow />}
      {prop.glow && <mesh name={`${name}~glow`} geometry={prop.glow} material={glowMaterial()} />}
    </group>
  )
}

export function Landmarks({ marks }: { marks: Record<string, Mark> }) {
  const props = useMemo(
    () => ({
      arch: makeArch(),
      boathouse: makeBoathouse(),
      canoes: makeCanoes(),
      rink: makeRink(),
      skatepost: makeSkatePost(),
      erratic: makeGiantErratic(),
      rowboat: makeRowboat(),
      icehouse: makeIceHouse(),
      cabin: makeCabin(),
      footbridge: makeFootbridge(),
      snowman: makeSnowman(),
      dam: makeDam(),
    }),
    [],
  )
  const fishDisc = useMemo(() => disc(FISH_WINDOW.r * 1.04, 24), [])
  const m = marks
  const at = (k: string): { position: V3; rotation: V3 } => ({ position: [m[k].x, m[k].y, m[k].z], rotation: [0, m[k].ry, 0] })
  const long = lakeById('long')
  const canoeAt = useMemo(() => {
    const [x, z] = lakeUV(long, 22.2, 15.5)
    return { position: [x, groundHeight(x, z) - 0.05, z] as V3, rotation: [0, m.boathouse.ry + 0.12, 0] as V3 }
  }, [long, m.boathouse.ry])
  return (
    <group name="landmarks">
      <LMesh name="entrance-arch" prop={props.arch} {...at('arch')} />
      <LMesh name="boathouse" prop={props.boathouse} {...at('boathouse')} />
      <LMesh name="canoe-rack" prop={props.canoes} castShadow={false} {...canoeAt} />
      <LMesh name="rink" prop={props.rink} castShadow={false} {...at('rink')} />
      <LMesh name="skate-post" prop={props.skatepost} castShadow={false} {...at('skatepost')} />
      <LMesh name="giant-erratic" prop={props.erratic} {...at('erratic')} />
      <LMesh name="rowboat" prop={props.rowboat} castShadow={false} {...at('rowboat')} />
      <LMesh name="ice-house" prop={props.icehouse} {...at('icehouse')} />
      <LMesh name="cabin" prop={props.cabin} {...at('cabin')} />
      <LMesh name="footbridge" prop={props.footbridge} castShadow={false} {...at('footbridge')} />
      <LMesh name="snowman" prop={props.snowman} {...at('snowman')} />
      <LMesh name="beaver-dam" prop={props.dam} castShadow={false} snow={false} />
      <mesh name="fish-window" geometry={fishDisc} material={windowMaterial()} position={[m.fishwindow.x, m.fishwindow.y + 0.035, m.fishwindow.z]} renderOrder={2} />
    </group>
  )
}
