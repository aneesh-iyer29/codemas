/**
 * One-off landmarks of the Frozen Coast, each merged into one prop (1–2 draw calls): the shipwreck, the
 * foghorn station, the whalebone arch, the anchor monument, the lifeboat station and its boat, the
 * smokehouse, the sea arch, and the part lists of the little vignettes (snowman sailor, telescope,
 * ice-fishing hole, message in a bottle, washing line) that the sector bakes into one mesh.
 */
import * as THREE from 'three'
import { roughen } from '../../materials'
import type { Part } from '../scatter'
import { buildProp } from '../scatter'
import { ball, box, buildPropWith, cone, cyl, dome, glow, hullGeo, paint, place, prism, rod, rock, torus, type V3 } from './geo'
import { anchorParts, barrelParts, COL, crateParts } from './props'

const memo = <T,>(f: () => T) => {
  let v: T | undefined
  return () => (v ??= f())
}

// ---------------------------------------------------------------------------------------------------------
// The shipwreck: an old brig heeled over in the sea ice (built upright, bow toward +Z; heel when placing)

const WRECK = { L: 26, W: 7.2, D: 5.0 }
export const shipwreck = memo(() => {
  const { L, W, D } = WRECK
  const P: Part[] = []
  const copper = new THREE.Color('#4d6b60'), dark = new THREE.Color('#4a3c31'), wale = new THREE.Color('#2b2420'), upper = new THREE.Color('#735d49')
  const hull = paint(hullGeo(L, W, D, 0.66, 16, 9), (_x, y) => (y < 1.3 ? copper : y < 3.5 ? dark : y < 4.3 ? wale : upper))
  // decks and houses
  P.push(box(W * 0.8, 0.25, L * 0.7, '#7d6a52', [0, D - 0.3, -0.8]))
  P.push(box(4.2, 1.0, 4.2, '#6e5946', [0, D + 0.15, 8.2]))
  P.push(box(4.4, 2.1, 4.8, '#6b5847', [0, D + 0.95, -8.6]))
  P.push(box(4.8, 0.22, 5.2, '#54443a', [0, D + 2.1, -8.6]))
  P.push(box(0.05, 0.9, 1.6, '#1b1714', [2.22, D + 1.1, -8.6]), box(0.05, 0.9, 1.6, '#1b1714', [-2.22, D + 1.1, -8.6]))
  P.push(box(1.0, 1.6, 0.05, '#2c231d', [0, D + 0.8, -6.18]))
  // ship's wheel
  P.push(cyl(0.08, 0.1, 1.1, COL.woodD, [0, D + 0.6, -5.4]), torus(0.5, 0.05, '#6b5338', [0, D + 1.25, -5.35], [0, 0, 0], Math.PI * 2, 12))
  for (let k = 0; k < 4; k++) P.push(rod([Math.cos((k * Math.PI) / 4) * 0.6, D + 1.25 + Math.sin((k * Math.PI) / 4) * 0.6, -5.35], [-Math.cos((k * Math.PI) / 4) * 0.6, D + 1.25 - Math.sin((k * Math.PI) / 4) * 0.6, -5.35], 0.025, '#6b5338', 4))
  // bowsprit and figurehead
  P.push(rod([0, D + 0.7, L / 2 - 2], [0, D + 3.6, L / 2 + 5.5], 0.25, '#5e4c3c', 6, 0.12))
  P.push(ball(0.28, 0.62, 0.3, '#e9e2d2', [0, D - 0.4, L / 2 + 0.2], [0.5, 0, 0]), ball(0.2, 0.2, 0.2, '#e9e2d2', [0, D + 0.25, L / 2 + 0.55]))
  // foremast (snapped near the top), its yards and tattered sails
  P.push(rod([0, D, 6], [0, D + 12.5, 6.3], 0.33, '#5e4c3c', 7, 0.22))
  P.push(cone(0.24, 1.1, '#7a6650', [0.05, D + 13.0, 6.32], [0, 0, 0.25], 5))
  P.push(rod([-4.6, D + 10.2, 6.5], [4.1, D + 8.6, 6.35], 0.14, '#4e3f33', 5))
  P.push(rod([-4.2, D + 6.1, 6.45], [4.3, D + 6.6, 6.45], 0.16, '#4e3f33', 5))
  const sail = (w: number, h: number, x: number, y: number, z: number, rz: number, rx = 0.06) => box(w, h, 0.05, COL.canvas, [x, y, z], [rx, 0, rz])
  P.push(sail(3.4, 2.8, -1.9, D + 8.6, 6.65, 0.12), sail(1.6, 2.0, 2.3, D + 7.7, 6.6, 0.18), sail(0.9, 1.3, 3.6, D + 8.2, 6.55, 0.4))
  for (let i = 0; i < 6; i++) P.push(sail(1.15, 1.0 + ((i * 7) % 5) * 0.4, -3.4 + i * 1.3, D + 5.4 - ((i * 7) % 5) * 0.2, 6.62, ((i % 3) - 1) * 0.06, 0.1))
  // the main mast is a splintered stump; the mizzen still stands with its gaff
  P.push(rod([0, D, -1.5], [0.2, D + 4.4, -1.4], 0.37, '#5e4c3c', 7, 0.3))
  P.push(cone(0.3, 1.2, '#7a6650', [0.25, D + 4.9, -1.35], [0, 0, -0.3], 5), cone(0.18, 0.9, '#7a6650', [0.05, D + 4.7, -1.55], [0.3, 0, 0.2], 5))
  P.push(rod([0, D + 2.0, -9.4], [0, D + 9.2, -9.6], 0.24, '#5e4c3c', 6, 0.16))
  P.push(rod([0, D + 7.6, -9.6], [0, D + 6.3, -14.2], 0.12, '#4e3f33', 5))
  P.push(box(0.05, 3.2, 3.4, COL.canvas, [0.1, D + 5.0, -12.0], [0.15, 0, 0.05]))
  // rigging
  for (const s of [-1, 1]) for (const z of [4.8, 6.2, 7.4]) P.push(rod([s * 3.5, D + 0.35, z], [s * 0.3, D + 10.5, 6.2], 0.03, '#2a2522', 3))
  P.push(rod([0, D + 12.2, 6.3], [0, D + 3.5, L / 2 + 5.3], 0.035, '#2a2522', 3))
  P.push(rod([0, D + 9.0, -9.6], [0, D + 11.5, 6.3], 0.03, '#2a2522', 3))
  for (const s of [-1, 1]) for (const z of [-8.6, -10.2]) P.push(rod([s * 3.3, D + 0.3, z], [s * 0.2, D + 8.5, -9.5], 0.028, '#2a2522', 3))
  // cargo on deck, snow heaped in the corners, icicles off the bowsprit and yards
  P.push(...place(crateParts(1.1, 0.8, 0.9), 1.4, D - 0.18, 1.8, 0.3), ...place(crateParts(1.0, 0.7, 0.8, '#94744f'), -1.2, D - 0.18, 0.4, -0.2))
  P.push(...place(barrelParts(), 0.3, D - 0.18, -3.0, 0), ...place(barrelParts(), -1.6, D - 0.18, -2.6, 0.4))
  P.push(dome(1.6, 0.6, 2.4, COL.snow, [-1.6, D - 0.2, 3.5]), dome(1.4, 0.5, 2.0, COL.snow, [1.7, D - 0.2, -4.0]), dome(1.8, 0.7, 1.6, COL.snow, [0, D + 0.65, 8.4]))
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    const x = -4.0 + t * 7.8
    P.push(cone(0.07, 0.5 + ((i * 5) % 4) * 0.25, '#d7eef7', [x, D + 9.9 - t * 1.4 - 0.4, 6.45], [Math.PI, 0, 0], 4))
  }
  for (let i = 0; i < 5; i++) P.push(cone(0.06, 0.6 + (i % 3) * 0.3, '#d7eef7', [0, D + 1.4 + i * 0.5, L / 2 - 0.5 + i * 0.95], [Math.PI, 0, 0], 4))
  const prop = buildPropWith(P, [hull])
  // bow lifted a little, as if the ice pushed it up
  prop.solid?.rotateX(-0.05)
  prop.glow?.rotateX(-0.05)
  return prop
})

/** The wreck's snapped main topmast, lying on the ice (origin at its middle, along X). */
export const fallenMast = memo(() =>
  buildProp([
    rod([-6, 0.32, 0], [6, 0.22, 0], 0.3, '#5e4c3c', 7, 0.2),
    rod([1.5, 0.3, -3.6], [2.2, 0.28, 3.8], 0.13, '#4e3f33', 5),
    box(3.6, 0.05, 2.6, COL.canvas, [3.0, 0.08, 1.0], [0, 0.3, 0.02]),
    cone(0.3, 1.0, '#7a6650', [-6.4, 0.33, 0], [0, 0, Math.PI / 2], 5),
    rod([1.8, 0.3, 3.6], [5.5, 0.05, 6.5], 0.03, '#2a2522', 3),
  ]),
)

// ---------------------------------------------------------------------------------------------------------
// The foghorn station: a squat white building with two great horns and a lattice radio mast (+Z = sea)

export const MAST = { x: -4.2, z: -3.2, h: 20 }
export const foghorn = memo(() => {
  const P: Part[] = []
  P.push(box(10.5, 2.6, 8.4, '#b9b3a7', [0, -0.6, 0]))
  P.push(box(6.2, 3.4, 5.0, '#ece8df', [0, 2.4, -0.6]))
  P.push(box(6.7, 0.35, 5.5, COL.red, [0, 4.27, -0.6]))
  P.push(box(1.1, 2.1, 0.08, '#2f4a3c', [-1.7, 1.75, 1.93]))
  P.push(glow(box(0.9, 0.75, 0.06, '#ffc27a', [1.3, 2.6, 1.93]), 2.0), box(1.05, 0.1, 0.12, COL.red, [1.3, 2.18, 1.96]))
  P.push(glow(box(0.06, 0.75, 0.9, '#ffc27a', [3.12, 2.6, -1.0]), 1.8))
  P.push(glow(box(0.06, 0.75, 0.9, '#ffc27a', [-3.12, 2.6, -1.5]), 1.8))
  // the horns
  for (const x of [-1.45, 1.45]) {
    P.push(cone(1.0, 3.0, '#30343a', [x, 5.35, 1.7], [-Math.PI / 2, 0, 0], 14))
    P.push(cyl(0.86, 0.86, 0.06, '#0f1114', [x, 5.35, 3.17], [Math.PI / 2, 0, 0], 14))
    P.push(torus(0.98, 0.06, COL.red, [x, 5.35, 3.2], [0, 0, 0], Math.PI * 2, 14))
    P.push(rod([x, 5.35, 0.2], [x * 0.5, 4.45, -1.2], 0.18, '#30343a', 6))
    P.push(box(0.5, 0.9, 0.5, '#30343a', [x, 4.85, 0.6]))
  }
  // railing along the seaward edge
  for (let i = 0; i <= 8; i++) P.push(cyl(0.05, 0.05, 1.0, COL.iron, [-4.9 + i * 1.225, 1.2, 4.0], [0, 0, 0], 4))
  P.push(rod([-4.9, 1.65, 4.0], [4.9, 1.65, 4.0], 0.04, COL.iron, 4), rod([-4.9, 1.2, 4.0], [4.9, 1.2, 4.0], 0.035, COL.iron, 4))
  // fuel tank on cradles
  P.push(cyl(0.75, 0.75, 3.0, '#a9b1b5', [3.1, 1.75, -3.4], [0, 0, Math.PI / 2], 10))
  P.push(box(0.3, 0.9, 1.3, COL.iron, [2.1, 1.1, -3.4]), box(0.3, 0.9, 1.3, COL.iron, [4.1, 1.1, -3.4]))
  // lattice mast: three legs banded red/white, zigzag braces
  const legs = [0, 1, 2].map((k) => (k / 3) * Math.PI * 2 + 0.3)
  const at = (k: number, y: number): V3 => {
    const rr = 0.6 - (y / MAST.h) * 0.35
    return [MAST.x + Math.cos(legs[k]) * rr, 0.7 + y, MAST.z + Math.sin(legs[k]) * rr]
  }
  for (let k = 0; k < 3; k++)
    for (let s = 0; s < 6; s++) P.push(rod(at(k, (s * MAST.h) / 6), at(k, ((s + 1) * MAST.h) / 6), 0.06, s % 2 ? COL.white : COL.red, 4))
  for (let y = 0; y < MAST.h - 1; y += 2)
    for (let k = 0; k < 3; k++) P.push(rod(at(k, y), at((k + 1) % 3, y + 2), 0.025, '#8a9096', 3))
  P.push(rod([MAST.x, 0.7 + MAST.h, MAST.z], [MAST.x, 0.7 + MAST.h + 3.2, MAST.z], 0.04, COL.iron, 4))
  P.push(box(1.0, 0.08, 1.0, COL.iron, [MAST.x, 0.7 + MAST.h, MAST.z]))
  for (const a of [0.6, 2.7, 4.8]) P.push(rod([MAST.x, 0.7 + MAST.h - 1, MAST.z], [MAST.x + Math.cos(a) * 9, -0.6, MAST.z + Math.sin(a) * 9], 0.02, '#5b6066', 3))
  // a little generator hut
  P.push(box(2.4, 2.0, 2.0, '#d9d3c7', [-3.4, 1.7, 2.6]), box(2.7, 0.2, 2.3, COL.red, [-3.4, 2.8, 2.6]))
  return buildProp(P)
})

// ---------------------------------------------------------------------------------------------------------
// Monuments

/** Two great whale jawbones meeting overhead (span 7.2 m, 7.6 m high), spanning local Z. */
export const whaleArch = memo(() => {
  const P: Part[] = []
  for (const s of [-1, 1]) {
    const N = 10
    let prev: V3 | null = null
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const a = t * Math.PI * 0.5
      const p: V3 = [s * (3.6 * Math.cos(a) + 0.12), 7.6 * Math.sin(a) ** 0.95, 0.3 * Math.sin(t * Math.PI) * s]
      if (prev) P.push(rod(prev, p, 0.38 - 0.2 * (t - 1 / N), t > 0.8 ? '#d8cfb8' : '#e8e0cb', 7, 0.38 - 0.2 * t))
      prev = p
    }
    P.push(rock(0.95, 0.55, 0.95, COL.granite, [s * 3.7, 0.12, 0], [0, s, 0], 50 + s))
  }
  P.push(torus(0.3, 0.09, COL.rope, [0, 7.45, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 8))
  P.push(rod([0.25, 7.45, 0], [0.4, 6.7, 0.1], 0.03, COL.rope, 3), rod([-0.2, 7.45, 0], [-0.35, 6.85, -0.1], 0.03, COL.rope, 3))
  return buildProp(P)
})

/** A great anchor on a granite plinth, chained between four bollards (~6.5 m). */
export const anchorMonument = memo(() => {
  const P: Part[] = []
  P.push(box(3.6, 0.3, 3.6, COL.graniteD, [0, 0.15, 0]))
  P.push({ geo: roughen(new THREE.BoxGeometry(2.4, 1.3, 2.4, 2, 1, 2), 0.06, 2, 8), color: COL.granite, pos: [0, 0.95, 0] })
  P.push(box(2.6, 0.18, 2.6, COL.graniteL, [0, 1.65, 0]))
  P.push(...place(anchorParts(2.2, '#2c3036'), 0, 1.55, 0, 0.3))
  // a loose chain from the ring down to the plinth
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    P.push(torus(0.13, 0.035, '#3a3f46', [0.25 + t * 1.1, 6.2 - t * 4.4 + Math.sin(t * Math.PI) * 0.4, 0.4 + t * 0.6], [i % 2 ? Math.PI / 2 : 0, 0.3, 0], Math.PI * 2, 6))
  }
  for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [2.1, 2.1], [-2.1, 2.1]] as const) P.push(cyl(0.16, 0.2, 0.75, COL.iron, [x, 0.37, z], [0, 0, 0], 7), cyl(0.24, 0.2, 0.1, COL.iron, [x, 0.78, z], [0, 0, 0], 7))
  for (const [a, b] of [[[-2.1, -2.1], [2.1, -2.1]], [[2.1, -2.1], [2.1, 2.1]], [[2.1, 2.1], [-2.1, 2.1]], [[-2.1, 2.1], [-2.1, -2.1]]] as const) {
    const m: V3 = [(a[0] + b[0]) / 2, 0.45, (a[1] + b[1]) / 2]
    P.push(rod([a[0], 0.68, a[1]], m, 0.03, '#3a3f46', 3), rod(m, [b[0], 0.68, b[1]], 0.03, '#3a3f46', 3))
  }
  return buildProp(P)
})

// ---------------------------------------------------------------------------------------------------------
// The lifeboat station and its boat (+Z = sea)

export const lifeboatHouse = memo(() => {
  const P: Part[] = []
  P.push(box(7.2, 0.5, 9.6, COL.graniteD, [0, 0.0, 0]))
  P.push(box(6.6, 5.0, 9.0, '#ece6da', [0, 2.75, 0]))
  P.push({ geo: prism(6.6, 3.8, 9.0), color: '#ece6da', pos: [0, 5.25, 0] })
  const pitch = Math.atan2(3.8, 3.3)
  for (const s of [-1, 1]) P.push(box(5.4, 0.22, 9.8, COL.red, [s * 1.72, 7.18, 0], [0, 0, -s * pitch]))
  P.push(box(0.3, 0.3, 9.9, COL.redD, [0, 9.1, 0]))
  P.push(box(3.8, 4.1, 0.1, '#2f4a3c', [0, 2.55, 4.52]))
  P.push(box(0.08, 4.1, 0.14, '#ece6da', [0, 2.55, 4.56]))
  P.push(box(4.4, 0.7, 0.12, COL.white, [0, 5.0, 4.55]), box(4.2, 0.5, 0.13, COL.red, [0, 5.0, 4.57]))
  P.push(glow(box(0.9, 1.1, 0.06, '#ffc27a', [0, 6.6, 4.53]), 2.0))
  for (const z of [-2.5, 1.0]) P.push(glow(box(0.06, 1.0, 1.1, '#ffc27a', [3.33, 3.2, z]), 1.8))
  // ridge lookout cupola and a flagpole
  P.push(box(1.4, 1.2, 1.4, '#ece6da', [0, 9.6, -1.8]), glow(box(1.46, 0.5, 1.2, '#ffd08a', [0, 9.75, -1.8]), 1.8), cone(1.1, 0.9, COL.red, [0, 10.6, -1.8], [0, Math.PI / 4, 0], 4))
  P.push(rod([2.8, 0, 5.4], [2.8, 9.5, 5.4], 0.06, COL.white, 5), box(1.4, 0.8, 0.03, COL.red, [3.55, 8.9, 5.4]), box(0.7, 0.4, 0.035, COL.white, [3.2, 9.1, 5.4]))
  P.push(glow(box(0.24, 0.3, 0.24, '#ffd58f', [-2.4, 4.4, 4.75]), 2.6))
  return buildProp(P)
})

/** The lifeboat: orange topsides, navy bottom, a little white wheelhouse (7 m, bow +Z). */
export const lifeboat = memo(() => {
  const navy = new THREE.Color(COL.navy), orange = new THREE.Color(COL.orange), white = new THREE.Color('#f2efe8')
  const hull = paint(hullGeo(7, 2.3, 1.45, 0.72, 12, 8), (_x, y) => (y < 0.62 ? navy : y < 1.28 ? orange : white))
  return buildPropWith(
    [
      box(1.9, 0.12, 4.6, '#6d6a66', [0, 1.2, -0.3]),
      box(1.5, 1.1, 1.8, '#f2efe8', [0, 1.8, -0.6]),
      box(1.56, 0.12, 1.9, COL.orange, [0, 2.4, -0.6]),
      glow(box(1.3, 0.38, 0.05, '#bfe3ff', [0, 1.95, 0.32]), 1.4),
      rod([0, 2.45, -0.9], [0, 3.6, -0.9], 0.04, COL.iron, 4),
      ...[-2.6, -1.4, 0.8, 2.0].map((z) => box(2.36, 0.08, 0.08, COL.white, [0, 1.38, z])),
    ],
    [hull],
  )
})

// ---------------------------------------------------------------------------------------------------------
// The smokehouse (the fisherman's shack): chimney, hung lantern, woodpile, fish on a line (+Z = door)

export const SMOKE_TOP: V3 = [1.45, 4.55, -0.85]
export const smokehouse = memo(() => {
  const P: Part[] = []
  P.push(box(4.4, 0.35, 3.6, COL.graniteD, [0, 0.1, 0]))
  P.push(box(4.2, 2.6, 3.4, '#7f6d5a', [0, 1.55, 0]))
  P.push({ geo: prism(4.2, 1.5, 3.4), color: '#7f6d5a', pos: [0, 2.85, 0], rot: [0, Math.PI / 2, 0], scale: [3.4 / 4.2, 1, 4.2 / 3.4] })
  for (const s of [-1, 1]) P.push(box(5.0, 0.18, 2.6, '#3d3530', [0, 3.55, s * 1.05], [s * 0.72, 0, 0]))
  P.push(box(0.75, 2.6, 0.75, COL.graniteD, [SMOKE_TOP[0], 3.1, SMOKE_TOP[2]]), box(0.9, 0.18, 0.9, COL.granite, [SMOKE_TOP[0], 4.42, SMOKE_TOP[2]]))
  P.push(box(0.95, 1.85, 0.08, '#4a2a22', [-0.9, 1.25, 1.72]))
  P.push(glow(box(0.75, 0.6, 0.06, '#ffbf70', [0.9, 1.75, 1.72]), 2.0), box(0.9, 0.08, 0.12, COL.woodD, [0.9, 1.42, 1.76]))
  // the hung lantern on its bracket by the door
  P.push(rod([-1.6, 2.45, 1.72], [-1.6, 2.45, 2.35], 0.03, COL.iron, 4), rod([-1.6, 2.45, 2.32], [-1.6, 2.22, 2.32], 0.012, COL.iron, 3))
  P.push(glow(box(0.2, 0.28, 0.2, '#ffcf80', [-1.6, 2.05, 2.32]), 3.0), cone(0.18, 0.15, COL.iron, [-1.6, 2.25, 2.32], [0, Math.PI / 4, 0], 4))
  // lean-to woodpile on the side
  P.push(box(0.1, 1.6, 2.6, COL.woodD, [-2.95, 0.8, 0]), box(1.0, 0.1, 2.9, '#3d3530', [-2.6, 1.65, 0], [0, 0, 0.25]))
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) P.push(rod([-2.75, 0.15 + row * 0.3, -1.15 + i * 0.44], [-2.25, 0.15 + row * 0.3, -1.15 + i * 0.44], 0.13, i % 2 ? '#a8865e' : '#94744f', 6))
  // fish on a line between the house and a pole
  P.push(rod([2.1, 0, 2.4], [2.1, 2.2, 2.4], 0.05, COL.woodD, 4), rod([2.1, 2.1, 2.4], [0.4, 2.3, 1.75], 0.012, COL.rope, 3))
  for (let i = 0; i < 5; i++) P.push(cone(0.07, 0.42, '#c9b48c', [1.9 - i * 0.33, 1.85 + i * 0.03, 2.32 - i * 0.12], [Math.PI, 0, 0], 4))
  return buildProp(P)
})

// ---------------------------------------------------------------------------------------------------------
// The natural sea arch (spans X, ~24 m wide, 21 m high) and the foot rubble

export const seaArch = memo(() => {
  const leg = (x: number, seed: number): Part => {
    const g = roughen(new THREE.CylinderGeometry(3.0, 4.6, 16, 9, 5), 0.5, 0.35, seed)
    return { geo: g, color: COL.granite, pos: [x, 7, 0] }
  }
  const lintel = roughen(new THREE.BoxGeometry(25, 7, 6.5, 18, 3, 2), 0.5, 0.3, 77)
  const p = lintel.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i)
    // carve the arch out of the underside, and hump the top a little
    if (y < 0) p.setY(i, y + Math.max(0, 5.2 * (1 - (x / 8.6) ** 2)))
    else p.setY(i, y + 1.2 * Math.max(0, 1 - (x / 12) ** 2))
  }
  lintel.computeVertexNormals()
  return buildProp([
    leg(-9.2, 71),
    leg(9.2, 72),
    { geo: lintel, color: COL.graniteL, pos: [0, 15.6, 0] },
    rock(3.2, 2.0, 2.8, COL.graniteD, [-12.5, 0.6, 2.5], [0, 0.4, 0], 73),
    rock(2.4, 1.5, 2.2, COL.granite, [12.2, 0.5, -2.6], [0, 1.2, 0], 74),
    rock(1.6, 1.0, 1.5, COL.graniteD, [5.0, 0.3, 3.6], [0, 2.0, 0], 75),
  ])
})

// ---------------------------------------------------------------------------------------------------------
// Vignette part lists (baked into one merged mesh by the sector)

export function snowmanParts(): Part[] {
  return [
    ball(0.7, 0.62, 0.7, COL.snow, [0, 0.5, 0]),
    ball(0.5, 0.46, 0.5, COL.snow, [0, 1.4, 0]),
    ball(0.36, 0.34, 0.36, COL.snow, [0, 2.08, 0]),
    cyl(0.33, 0.33, 0.14, COL.navy, [0, 2.38, 0], [0, 0, 0], 12),
    cyl(0.35, 0.33, 0.1, '#f2efe8', [0, 2.47, 0], [0, 0, 0], 12),
    box(0.42, 0.04, 0.22, '#161616', [0, 2.33, 0.36], [0.25, 0, 0]),
    ball(0.06, 0.06, 0.03, COL.brass, [0, 2.4, 0.33]),
    cone(0.06, 0.32, COL.orange, [0, 2.08, 0.46], [Math.PI / 2, 0, 0], 6),
    ball(0.04, 0.04, 0.04, '#111111', [0.12, 2.2, 0.31]),
    ball(0.04, 0.04, 0.04, '#111111', [-0.12, 2.2, 0.31]),
    torus(0.38, 0.09, COL.red, [0, 1.78, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 10),
    box(0.16, 0.5, 0.05, COL.red, [0.25, 1.55, 0.36], [0.2, 0, 0.2]),
    ...[1.25, 1.45, 1.65].map((y) => ball(0.05, 0.05, 0.05, '#111111', [0, y, 0.47])),
    rod([0.04, 1.95, 0.33], [0.24, 1.92, 0.55], 0.02, '#5a3a24', 4),
    cyl(0.05, 0.04, 0.09, '#5a3a24', [0.25, 1.98, 0.56], [0, 0, 0], 6),
    rod([0.45, 1.45, 0], [1.15, 1.85, 0.15], 0.035, '#4a3424', 4),
    rod([-0.45, 1.45, 0], [-1.05, 1.15, 0.25], 0.035, '#4a3424', 4),
  ]
}

/** A brass telescope on a tripod, pointing along +Z. */
export function telescopeParts(): Part[] {
  return [
    ...[0, 2.1, 4.2].map((a) => rod([Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62 - 0.1], [0, 1.35, 0], 0.035, '#5a4532', 4)),
    cyl(0.08, 0.08, 0.12, COL.brass, [0, 1.4, 0]),
    rod([0, 1.48, -0.55], [0, 1.66, 0.75], 0.075, COL.brass, 8, 0.11),
    cyl(0.12, 0.12, 0.08, '#8a6d22', [0, 1.665, 0.76], [Math.PI / 2 - 0.14, 0, 0], 8),
    cyl(0.04, 0.04, 0.16, '#3a3020', [0, 1.46, -0.62], [Math.PI / 2 - 0.14, 0, 0], 6),
  ]
}

export function iceFishParts(): Part[] {
  return [
    cyl(0.6, 0.6, 0.05, '#0d1a22', [0, 0.03, 0], [0, 0, 0], 16),
    torus(0.64, 0.09, '#e9f3f7', [0, 0.04, 0], [Math.PI / 2, 0, 0], Math.PI * 2, 14),
    cyl(0.22, 0.18, 0.38, '#8d969c', [1.0, 0.19, 0.3], [0, 0, 0], 10),
    torus(0.2, 0.012, COL.iron, [1.0, 0.42, 0.3], [0, 0.4, 0], Math.PI, 6),
    box(0.42, 0.06, 0.42, COL.plank, [-0.95, 0.45, -0.2]),
    ...[[-1.12, -0.37], [-0.78, -0.37], [-0.95, 0.0]].map(([x, z]) => rod([x, 0, z], [-0.95, 0.42, -0.2], 0.025, COL.woodD, 3)),
    rod([-0.8, 0.5, -0.1], [0.1, 1.3, 0.1], 0.015, '#3a3020', 3),
    rod([0.1, 1.3, 0.1], [0.1, 0.05, 0.1], 0.004, '#dddddd', 3),
    ball(0.26, 0.05, 0.08, '#a8b4bc', [0.55, 0.05, -0.75], [0, 0.6, 0], true),
    ball(0.22, 0.05, 0.07, '#9aa8b0', [0.85, 0.05, -0.55], [0, -0.3, 0], true),
  ]
}

export function bottleParts(): Part[] {
  return [
    cyl(0.07, 0.07, 0.26, '#2f7a4a', [0, 0.07, 0], [0, 0, Math.PI / 2 - 0.1], 8),
    cyl(0.03, 0.035, 0.1, '#2f7a4a', [0.17, 0.09, 0], [0, 0, Math.PI / 2 - 0.1], 6),
    cyl(0.026, 0.026, 0.04, '#8a6a42', [0.23, 0.095, 0], [0, 0, Math.PI / 2 - 0.1], 6),
    cyl(0.04, 0.04, 0.18, '#f2ead6', [-0.02, 0.07, 0], [0, 0, Math.PI / 2 - 0.1], 6),
    dome(0.3, 0.06, 0.2, COL.snow, [-0.12, 0, 0.08]),
  ]
}

/** A washing line of frozen laundry between two poles (along X, 5 m). */
export function laundryParts(): Part[] {
  const P: Part[] = [rod([-2.5, 0, 0], [-2.5, 2.1, 0], 0.05, COL.woodD, 4), rod([2.5, 0, 0], [2.5, 2.1, 0], 0.05, COL.woodD, 4), rod([-2.5, 2.0, 0], [2.5, 1.95, 0], 0.012, COL.rope, 3)]
  const cloth = ['#c8323a', '#f2efe8', '#3f6f9a', '#e8c35a', '#5b8f5e', '#f2efe8']
  for (let i = 0; i < 6; i++) P.push(box(0.5 + (i % 3) * 0.15, 0.55 + (i % 2) * 0.3, 0.03, cloth[i], [-1.9 + i * 0.75, 1.68 - (i % 2) * 0.15, 0], [0, 0, (i % 2 ? 1 : -1) * 0.04]))
  return P
}

/** A wheelbarrow of firewood. */
export function barrowParts(): Part[] {
  return [
    box(0.75, 0.32, 1.0, '#6d7a82', [0, 0.55, 0], [0.12, 0, 0]),
    cyl(0.22, 0.22, 0.08, COL.iron, [0, 0.22, 0.62], [0, 0, Math.PI / 2], 10),
    rod([-0.28, 0.5, -0.3], [-0.32, 0.62, -1.15], 0.03, COL.woodD, 4),
    rod([0.28, 0.5, -0.3], [0.32, 0.62, -1.15], 0.03, COL.woodD, 4),
    rod([-0.25, 0.42, -0.2], [-0.28, 0.0, -0.4], 0.025, COL.woodD, 3),
    rod([0.25, 0.42, -0.2], [0.28, 0.0, -0.4], 0.025, COL.woodD, 3),
    ...[0, 1, 2].map((i) => rod([-0.25, 0.8 + (i % 2) * 0.1, -0.25 + i * 0.25], [0.25, 0.82, -0.2 + i * 0.25], 0.08, '#a8865e', 6)),
  ]
}

// ---------------------------------------------------------------------------------------------------------
// The roofless stone ruin of an old crofter's cottage (+Z = the doorway side; back wall at z = −2.6)

export const ruin = memo(() => {
  const P: Part[] = []
  const wall = (w: number, h: number, d: number, x: number, z: number, seed: number, color = COL.granite): Part => ({
    geo: roughen(new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w * 1.4)), 2, Math.max(1, Math.round(d * 1.4))), 0.07, 3.6, seed),
    color,
    pos: [x, h / 2 - 0.08, z],
  })
  // back wall, stepping down where it has fallen
  P.push(wall(2.5, 2.4, 0.7, -2.15, -2.6, 81), wall(2.5, 1.7, 0.7, 0.3, -2.6, 82), wall(1.9, 1.05, 0.7, 2.45, -2.6, 83, COL.graniteD))
  // the left gable still stands to its apex, chimney and all
  P.push(wall(0.7, 2.4, 5.6, -3.2, 0, 84))
  P.push({ geo: prism(5.6, 1.6, 0.7), color: COL.granite, pos: [-3.2, 2.32, 0], rot: [0, Math.PI / 2, 0] })
  P.push(wall(0.9, 1.1, 0.9, -3.2, 0.2, 85, COL.graniteD))
  P.push(box(0.9, 0.9, 0.9, COL.graniteD, [-3.2, 4.3, 0.2]), box(1.05, 0.14, 1.05, COL.graniteL, [-3.2, 4.8, 0.2]))
  // the right wall is half gone; the front is a low rubble line either side of the doorway
  P.push(wall(0.7, 1.45, 2.4, 3.2, -0.4, 86), wall(0.7, 0.8, 1.7, 3.2, 1.6, 87, COL.graniteD))
  P.push(wall(2.7, 0.95, 0.7, -2.05, 2.6, 88), wall(2.5, 0.55, 0.7, 2.15, 2.6, 89, COL.graniteD))
  P.push(box(0.4, 1.7, 0.55, COL.graniteL, [-0.55, 0.85, 2.6]), box(0.4, 1.25, 0.55, COL.graniteL, [0.9, 0.62, 2.6], [0, 0, -0.08]))
  // the fallen lintel, a roof beam leaning in, the hearth with its old pot
  P.push(box(1.9, 0.32, 0.42, COL.graniteL, [0.25, 0.14, 3.55], [0, 0.35, 0.05]))
  P.push(rod([-2.9, 3.5, 0.1], [2.3, 0.12, 1.3], 0.13, '#5a4a3b', 6), rod([-2.9, 2.6, -1.6], [-0.6, 0.1, -1.9], 0.1, '#5a4a3b', 5))
  P.push(box(1.0, 0.45, 1.5, COL.graniteD, [-2.45, 0.2, 0.2]), box(0.6, 0.6, 0.9, '#2b2a2a', [-2.62, 0.75, 0.2]))
  P.push(ball(0.32, 0.26, 0.32, '#26282b', [-1.75, 0.3, 0.7]), torus(0.3, 0.03, '#26282b', [-1.75, 0.52, 0.7], [Math.PI / 2, 0, 0], Math.PI * 2, 8))
  // snow drifted into the corners, rubble outside
  P.push(dome(1.5, 0.55, 1.0, COL.snow, [1.9, 0, -1.6]), dome(1.2, 0.45, 1.3, COL.snow, [-2.2, 0, 1.7]), dome(1.6, 0.4, 1.0, COL.snow, [2.5, 0, 3.5]))
  for (const [x, z, s, seed] of [[4.3, 1.0, 0.55, 91], [3.9, 2.9, 0.4, 92], [4.6, -1.8, 0.45, 93], [1.6, 4.0, 0.35, 94], [-4.3, 2.2, 0.4, 95], [0.2, -3.6, 0.5, 96]] as const)
    P.push(rock(s * 1.3, s * 0.8, s, seed % 2 ? COL.granite : COL.graniteD, [x, s * 0.25, z], [0, seed, 0], seed))
  // a rowan seeded itself in the corner: a bare little tree with red berries
  P.push(rod([2.3, 0, 1.4], [2.5, 1.6, 1.3], 0.09, '#5c4d40', 5, 0.06), rod([2.5, 1.5, 1.3], [3.1, 2.6, 1.6], 0.05, '#5c4d40', 4, 0.03), rod([2.45, 1.3, 1.3], [1.8, 2.4, 0.9], 0.05, '#5c4d40', 4, 0.03), rod([2.5, 1.6, 1.3], [2.6, 2.8, 0.8], 0.045, '#5c4d40', 4, 0.025))
  for (const [x, y, z] of [[3.1, 2.6, 1.6], [1.8, 2.4, 0.9], [2.6, 2.8, 0.8], [2.9, 2.2, 1.5]] as const) P.push(ball(0.14, 0.11, 0.14, '#c8323a', [x, y, z], [0, 0, 0], true))
  return buildProp(P)
})
