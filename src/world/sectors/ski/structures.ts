/**
 * Built structures of the ski sector: lift towers, chairs, gondola cabins, huts, avalanche fences, the
 * entrance arch, the groomer, igloo, snowman, bleachers and loungers. Every builder returns a Prop (merged
 * parts, 1–2 draw calls) in its own local frame (y = 0 at the ground, +Z = its front).
 */
import * as THREE from 'three'
import { buildProp, type Part } from '../scatter'
import { ball, beam, both, box, C, cone, cyl, domeGeo, rod, torusGeo, type V3 } from './parts'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

// ---------------------------------------------------------------------------------------------------------
// Lifts

/** A lattice lift-tower shaft of unit height (scale y by the tower height), footing included. */
export const towerShaftProp = lazy(() => {
  const parts: Part[] = []
  const b = 0.7, t = 0.3
  const corners: [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]
  for (const [sx, sz] of corners) parts.push(beam([sx * b, 0, sz * b], [sx * t, 1, sz * t], 0.13, C.steel))
  const lv = 5
  for (let i = 0; i < lv; i++) {
    const y0 = i / lv, y1 = (i + 1) / lv
    const w0 = b + (t - b) * y0, w1 = b + (t - b) * y1
    for (let k = 0; k < 4; k++) {
      const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4]
      parts.push(beam([ax * w0, y0, az * w0], [bx * w1, y1, bz * w1], 0.05, C.steel))
      parts.push(beam([bx * w0, y0, bz * w0], [ax * w1, y1, az * w1], 0.05, C.steel))
      parts.push(beam([ax * w1, y1, az * w1], [bx * w1, y1, bz * w1], 0.06, C.steelDark))
    }
  }
  return buildProp(parts)
})

/** Concrete footing for a lift tower: 0.45 m out of level snow and 0.95 m into it, so it doesn't float on a slope. */
export const footingProp = lazy(() => buildProp([box([2.0, 1.4, 2.0], C.concrete, [0, -0.25, 0]), box([2.3, 0.12, 2.3], '#8f9196', [0, -0.89, 0])]))

/** Lift tower head: crossarm with sheave trains under both cables (cables run along local Z, ±gauge in x). */
function towerHeadParts(gauge: number): Part[] {
  const parts: Part[] = [box([gauge * 2 + 1.2, 0.34, 0.42], C.steel, [0, 0, 0]), box([0.5, 0.9, 0.5], C.steelDark, [0, -0.5, 0])]
  for (const s of [-1, 1]) {
    const x = s * gauge
    parts.push(box([0.16, 0.5, 0.16], C.steelDark, [x, -0.3, 0]))
    parts.push(box([0.14, 0.14, 1.8], C.steel, [x, -0.6, 0]))
    for (const z of [-0.6, 0, 0.6]) parts.push({ geo: torusGeo(0.3, 10), color: C.rubber, pos: [x, -0.72, z], rot: [0, Math.PI / 2, 0], scale: [0.16, 0.16, 0.16] })
  }
  // catwalk + ladder hoops
  parts.push(box([gauge * 2 + 0.6, 0.05, 0.7], C.steelLight, [0, 0.22, 0.45]))
  parts.push(box([gauge * 2 + 0.6, 0.04, 0.04], C.yellow, [0, 0.75, 0.78]))
  return parts
}
export const towerHeadProp = lazy(() => buildProp(towerHeadParts(1.8)))

/** A two-seat chair hanging from its grip at the origin, facing +Z (its direction of travel). */
export function chairParts(): Part[] {
  const S = -2.9
  return [
    box([0.32, 0.26, 0.42], C.steelDark, [0, 0, 0]),
    box([0.08, 2.35, 0.08], C.steel, [0, -1.2, 0]),
    box([1.5, 0.08, 0.08], C.steel, [0, -2.38, 0]),
    ...both((s) => [box([0.06, 0.62, 0.06], C.steel, [s * 0.72, -2.68, 0]), box([0.06, 0.06, 0.8], C.steel, [s * 0.72, S - 0.12, 0.42])]),
    box([1.42, 0.1, 0.78], C.chair, [0, S - 0.05, 0.42]),
    box([1.42, 0.56, 0.08], C.chair, [0, S + 0.3, 0.02], [-0.12, 0, 0]),
    box([1.5, 0.05, 0.05], C.steelLight, [0, S + 1.2, 0.3]),
    box([0.05, 0.6, 0.05], C.steelLight, [-0.72, S + 0.92, 0.17], [-0.4, 0, 0]),
    box([0.05, 0.05, 0.5], C.steelLight, [0.72, S + 1.2, 0.55]),
    box([1.0, 0.05, 0.28], C.steelLight, [0, S - 0.75, 0.86]),
  ]
}
export const chairProp = lazy(() => buildProp(chairParts()))

/** A gondola cabin hanging from its grip at the origin (white: tinted per instance), facing +Z. */
export const cabinProp = lazy(() => {
  const g = new THREE.CapsuleGeometry(0.85, 0.6, 3, 10)
  return buildProp([
    box([0.3, 0.25, 0.4], C.steelDark, [0, 0, 0]),
    box([0.08, 1.6, 0.08], C.steel, [0, -0.85, 0]),
    box([0.9, 0.08, 0.08], C.steel, [0, -1.62, 0]),
    { geo: g, color: C.white, pos: [0, -2.7, 0], scale: [0.95, 0.85, 1.05] },
    box([1.75, 0.5, 0.55], C.glass, [0, -2.5, 0]),
    box([0.55, 0.5, 2.05], C.glass, [0, -2.5, 0]),
    box([1.3, 0.12, 1.3], C.steelLight, [0, -1.72, 0]),
  ])
})

/** A T-bar hanger: grip, spring box, rod and the T, hanging from the cable at the origin. */
export const tbarHangerProp = lazy(() =>
  buildProp([box([0.2, 0.18, 0.3], C.steelDark, [0, 0, 0]), cyl(0.09, 0.9, C.red, [0, -0.6, 0], [0, 0, 0], 8), cyl(0.025, 2.5, C.steelLight, [0, -2.3, 0], [0, 0, 0], 4), cyl(0.04, 1.0, C.steelDark, [0, -3.55, 0], [0, 0, Math.PI / 2], 6)]),
)
/** A T-bar tower: a tapered pole with a crossarm carrying the rope over sheaves at ±1.4 m (along local X). */
export const tbarTowerProp = lazy(() =>
  buildProp([
    box([1.2, 0.4, 1.2], C.concrete, [0, 0.1, 0]),
    cyl(0.18, 7.2, C.steel, [0, 3.6, 0], [0, 0, 0], 8, 0.75),
    box([3.4, 0.22, 0.26], C.steel, [0, 7.0, 0]),
    box([0.5, 0.5, 0.3], C.steelDark, [0, 7.0, 0]),
    ...both((s) => [
      { geo: torusGeo(0.3, 10), color: C.rubber, pos: [s * 1.4, 6.75, 0] as V3, rot: [0, Math.PI / 2, 0] as V3, scale: [0.22, 0.22, 0.22] as V3 },
      box([0.12, 0.4, 0.12], C.steelDark, [s * 1.4, 6.98, 0]),
    ]),
    box([0.06, 2.4, 0.06], C.yellow, [0.22, 4.6, 0]),
  ]),
)

// ---------------------------------------------------------------------------------------------------------
// Huts and shelters

type HutOpts = { w: number; d: number; wall: number; wallColor: string; roofColor: string; trim: string; door: string; chimney?: boolean; cross?: boolean }
/** A gabled alpine hut (ridge along x), front (+Z) with door and windows; windows glow warm. */
export function hutParts(o: HutOpts): Part[] {
  const { w, d, wall } = o
  const parts: Part[] = [box([w + 0.3, 0.5, d + 0.3], C.rockDark, [0, 0.15, 0]), box([w, wall, d], o.wallColor, [0, 0.4 + wall / 2, 0])]
  // log courses
  for (let y = 0.7; y < wall; y += 0.42) {
    parts.push(box([w + 0.12, 0.08, 0.05], o.trim, [0, 0.4 + y, d / 2 + 0.02]))
    parts.push(box([w + 0.12, 0.08, 0.05], o.trim, [0, 0.4 + y, -d / 2 - 0.02]))
  }
  // gables + roof
  const pitch = 0.62
  const half = d / 2 + 0.6
  const rise = Math.tan(pitch) * half
  const slope = half / Math.cos(pitch)
  const top = 0.4 + wall
  const gable = new THREE.Shape()
  gable.moveTo(-d / 2, 0)
  gable.lineTo(d / 2, 0)
  gable.lineTo(0, Math.tan(pitch) * (d / 2))
  gable.closePath()
  const gg = new THREE.ExtrudeGeometry(gable, { depth: w - 0.02, bevelEnabled: false })
  gg.translate(0, 0, -(w - 0.02) / 2)
  parts.push({ geo: gg, color: o.wallColor, pos: [0, top, 0], rot: [0, Math.PI / 2, 0] })
  for (const s of [-1, 1]) {
    parts.push(box([w + 1.2, 0.26, slope + 0.25], o.roofColor, [0, top + rise / 2 - 0.05, (s * half) / 2], [s * pitch, 0, 0]))
    parts.push(box([w + 1.25, 0.24, slope + 0.2], C.snow, [0, top + rise / 2 + 0.19, (s * half) / 2 - s * 0.04], [s * pitch, 0, 0]))
  }
  // door, windows, shutters, sill boxes
  parts.push(box([1.05, 1.95, 0.08], o.door, [w * 0.18, 0.4 + 0.98, d / 2 + 0.05]))
  parts.push(box([0.5, 0.3, 0.04], '#ffcf8a', [w * 0.18, 0.4 + 1.65, d / 2 + 0.1], [0, 0, 0], { glow: true, intensity: 2 }))
  const winX = [-w * 0.25, w * 0.42]
  for (const x of winX) {
    parts.push(box([0.85, 0.75, 0.04], '#ffc777', [x, 0.4 + 1.55, d / 2 + 0.06], [0, 0, 0], { glow: true, intensity: 2.2 }))
    parts.push(box([0.06, 0.75, 0.05], o.trim, [x, 0.4 + 1.55, d / 2 + 0.09]))
    for (const s of [-1, 1]) parts.push(box([0.36, 0.85, 0.06], C.shutter, [x + s * 0.62, 0.4 + 1.55, d / 2 + 0.08]))
    parts.push(box([1.0, 0.2, 0.26], o.trim, [x, 0.4 + 1.08, d / 2 + 0.15]))
  }
  for (const s of [-1, 1]) {
    parts.push(box([0.04, 0.6, 0.7], '#ffc777', [s * (w / 2 + 0.03), 0.4 + 1.6, 0], [0, 0, 0], { glow: true, intensity: 2 }))
    for (const z of [-0.5, 0.5]) parts.push(box([0.06, 0.7, 0.3], C.shutter, [s * (w / 2 + 0.05), 0.4 + 1.6, z]))
  }
  if (o.chimney) {
    parts.push(box([0.8, 2.6, 0.8], C.rockDark, [-w * 0.3, top + rise * 0.55, -d * 0.12]))
    parts.push(box([0.95, 0.3, 0.95], C.snow, [-w * 0.3, top + rise * 0.55 + 1.35, -d * 0.12]))
  }
  if (o.cross) {
    parts.push(box([1.2, 1.2, 0.06], C.white, [-w * 0.05, top + rise * 0.45, d / 2 + 0.06]))
    parts.push(box([0.9, 0.28, 0.04], C.red, [-w * 0.05, top + rise * 0.45, d / 2 + 0.1]))
    parts.push(box([0.28, 0.9, 0.04], C.red, [-w * 0.05, top + rise * 0.45, d / 2 + 0.1]))
  }
  return parts
}
/** Chimney top of an alpine hut (prop-local), where smoke rises. */
export const hutChimney = (w: number, d: number, wall: number) => {
  const half = d / 2 + 0.6
  const rise = Math.tan(0.62) * half
  return [-w * 0.3, 0.4 + wall + rise * 0.55 + 1.5, -d * 0.12] as V3
}
export const HUT = { w: 7, d: 5, wall: 2.9 }
export const hutProp = lazy(() => buildProp(hutParts({ ...HUT, wallColor: C.wood, roofColor: '#4b3326', trim: C.woodDark, door: C.shutter, chimney: true })))
export const AID = { w: 5.6, d: 4.4, wall: 2.6 }
export const aidHutProp = lazy(() => buildProp(hutParts({ ...AID, wallColor: '#e9e4da', roofColor: C.red, trim: '#b9b2a6', door: C.red, cross: true })))

/** A row of avalanche snow bridges: one 4 m bay of steel beams leaning into the slope (uphill = local −Z). */
export const avalancheFenceProp = lazy(() => {
  const parts: Part[] = []
  const lean = 0.3
  for (const x of [-2, 0, 2]) {
    const top: V3 = [x, 3.2 * Math.cos(lean), -3.2 * Math.sin(lean)]
    parts.push(beam([x, -0.3, 0], top, 0.16, C.steelDark))
    parts.push(beam([x, -0.3, 1.9], [x, top[1] * 0.92, top[2] + 0.1], 0.1, C.steelDark))
  }
  for (let i = 0; i < 6; i++) {
    const t = 0.12 + i * 0.16
    parts.push(box([4.3, 0.18, 0.14], i % 2 ? C.steel : C.steelDark, [0, 3.2 * t * Math.cos(lean), -3.2 * t * Math.sin(lean) - 0.12], [-lean, 0, 0]))
  }
  return buildProp(parts)
})

// ---------------------------------------------------------------------------------------------------------
// The entrance arch

/** The resort gateway over the path: two log towers and a beam with a banner board (text drawn separately). */
export const ARCH = { half: 6.2, beamY: 6.4, boardY: 7.4 }
export const archProp = lazy(() => {
  const parts: Part[] = []
  for (const s of [-1, 1]) {
    const x = s * ARCH.half
    parts.push(box([1.9, 0.6, 1.9], C.rockDark, [x, 0.2, 0]))
    for (let i = 0; i < 11; i++) {
      const y = 0.5 + i * 0.68
      const along = i % 2 === 0
      for (const o of [-0.62, 0.62]) parts.push(cyl(0.2, 1.7, i % 3 ? C.wood : C.woodLight, along ? [x + o, y, 0] : [x, y, o], along ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2], 7))
    }
    parts.push(cone(1.45, 1.2, '#4b3326', [x, 8.25, 0], [0, Math.PI / 4, 0], 4))
    parts.push(cone(1.3, 0.9, C.snow, [x, 8.5, 0], [0, Math.PI / 4, 0], 4))
    parts.push(cyl(0.04, 2.0, C.steelLight, [x, 9.6, 0], [0, 0, 0], 4))
    parts.push(box([0.02, 0.5, 0.8], s > 0 ? C.blue : C.red, [x, 10.25, 0.42]))
  }
  parts.push(box([ARCH.half * 2 + 1.4, 0.55, 0.55], C.woodDark, [0, ARCH.beamY, 0]))
  parts.push(box([ARCH.half * 2 - 0.4, 1.6, 0.18], C.wood, [0, ARCH.boardY, 0]))
  parts.push(box([ARCH.half * 2 - 0.1, 0.16, 0.24], C.woodDark, [0, ARCH.boardY + 0.86, 0]))
  parts.push(box([ARCH.half * 2 - 0.1, 0.16, 0.24], C.woodDark, [0, ARCH.boardY - 0.86, 0]))
  parts.push(box([ARCH.half * 2, 0.22, 0.42], C.snow, [0, ARCH.boardY + 1.0, 0]))
  // crossed skis on both sides of the board
  for (const s of [-1, 1]) {
    for (const r of [0.45, -0.45]) parts.push(box([0.14, 2.1, 0.05], s > 0 ? C.blue : C.red, [s * (ARCH.half - 1.0), ARCH.boardY, 0.14], [0, 0, r]))
    parts.push(box([0.14, 2.1, 0.05], s > 0 ? C.blue : C.red, [s * (ARCH.half - 1.0), ARCH.boardY, -0.14], [0, 0, 0.45]))
  }
  // lanterns under the beam
  for (const s of [-1, 1]) {
    parts.push(cyl(0.015, 0.6, C.black, [s * 3.2, ARCH.beamY - 0.55, 0], [0, 0, 0], 4))
    parts.push(box([0.3, 0.42, 0.3], '#ffcf8a', [s * 3.2, ARCH.beamY - 1.05, 0], [0, 0, 0], { glow: true, intensity: 2.6 }))
    parts.push(box([0.38, 0.06, 0.38], C.black, [s * 3.2, ARCH.beamY - 0.8, 0]))
  }
  return buildProp(parts)
})

// ---------------------------------------------------------------------------------------------------------
// Snow play

/** An igloo of snow blocks with an entrance tunnel (+Z) and a lantern glowing in the doorway. */
export const iglooProp = lazy(() => {
  const parts: Part[] = [{ geo: domeGeo(16), color: '#eef3fb', scale: [2.4, 2.1, 2.4] }]
  for (let i = 1; i < 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    const r = Math.cos(a) * 2.42
    parts.push({ geo: torusGeo(0.04, 18), color: '#cdd8ea', pos: [0, Math.sin(a) * 2.12, 0], rot: [Math.PI / 2, 0, 0], scale: [r, r, r] })
  }
  const tunnel = new THREE.CylinderGeometry(0.85, 0.85, 1.8, 10, 1, false, -Math.PI / 2, Math.PI)
  parts.push({ geo: tunnel, color: '#eef3fb', pos: [0, 0, 2.5], rot: [Math.PI / 2, 0, 0] })
  parts.push(box([0.9, 1.0, 0.1], '#1e2440', [0, 0.45, 3.36]))
  parts.push(box([0.24, 0.32, 0.24], '#ffb45c', [0.55, 0.2, 3.6], [0, 0, 0], { glow: true, intensity: 3 }))
  parts.push(box([0.3, 0.05, 0.3], C.black, [0.55, 0.39, 3.6]))
  return buildProp(parts)
})

/** A snowman wearing ski goggles, a bobble hat and a scarf. */
export const snowmanProp = lazy(() =>
  buildProp([
    ball(0.7, C.snow, [0, 0.6, 0], [0, 0, 0], 2),
    ball(0.52, C.snow, [0, 1.5, 0], [0, 0, 0], 2),
    ball(0.38, C.snow, [0, 2.2, 0], [0, 0, 0], 2),
    cone(0.07, 0.36, C.orange, [0, 2.2, 0.48], [Math.PI / 2, 0, 0], 6),
    { geo: torusGeo(0.22, 14), color: C.red, pos: [0, 1.92, 0], rot: [Math.PI / 2, 0, 0], scale: [0.36, 0.36, 0.5] },
    box([0.16, 0.5, 0.06], C.red, [0.2, 1.65, 0.3], [0.1, 0, 0.2]),
    box([0.62, 0.1, 0.4], C.black, [0, 2.32, 0.08]),
    box([0.42, 0.17, 0.08], '#ff9a2e', [0, 2.33, 0.34], [0, 0, 0], { glow: true, intensity: 1.3 }),
    ball([0.4, 0.22, 0.4], C.blue, [0, 2.5, 0], [0, 0, 0], 1),
    ball(0.1, C.white, [0, 2.74, 0]),
    rod([0.45, 1.55, 0], [1.15, 2.0, 0.1], 0.03, C.woodDark, 4),
    rod([-0.45, 1.55, 0], [-1.1, 1.8, -0.15], 0.03, C.woodDark, 4),
    ball(0.05, C.black, [0, 1.62, 0.5]),
    ball(0.05, C.black, [0, 1.42, 0.52]),
  ]),
)

/** The snow groomer (piste basher), blade lowered, facing +Z. Beacon glow on the cab roof. */
export const groomerProp = lazy(() => {
  const parts: Part[] = []
  for (const s of [-1, 1]) {
    parts.push(box([1.15, 1.0, 5.4], C.rubber, [s * 1.75, 0.5, 0]))
    for (let i = 0; i < 18; i++) parts.push(box([1.2, 0.08, 0.12], '#3a3a42', [s * 1.75, 1.01, -2.55 + i * 0.3]))
    for (const z of [-2.1, -0.7, 0.7, 2.1]) parts.push(cyl(0.42, 1.18, '#505058', [s * 1.75, 0.5, z], [0, 0, Math.PI / 2], 10))
  }
  parts.push(box([2.5, 1.1, 5.2], C.red, [0, 1.35, -0.1]))
  parts.push(box([2.3, 1.4, 2.0], C.red, [0, 2.6, 0.9]))
  parts.push(box([2.36, 0.9, 1.9], C.glass, [0, 2.8, 0.95]))
  parts.push(box([2.4, 0.12, 2.1], C.white, [0, 3.35, 0.9]))
  parts.push(box([0.3, 0.2, 0.3], C.orange, [0, 3.55, 0.6], [0, 0, 0], { glow: true, intensity: 3 }))
  parts.push(box([1.8, 0.25, 0.25], C.black, [0, 3.48, 1.6]))
  parts.push(box([2.6, 0.6, 1.8], C.steelDark, [0, 1.6, -1.8]))
  // the front blade (lowered) on its arms
  parts.push(box([4.8, 1.25, 0.2], C.steelLight, [0, 0.55, 3.75], [-0.15, 0, 0]))
  parts.push(box([4.8, 0.14, 0.4], C.steel, [0, 0.0, 3.85]))
  for (const s of [-1, 1]) parts.push(beam([s * 1.1, 1.2, 2.3], [s * 1.6, 0.7, 3.6], 0.18, C.steelDark))
  // the rear tiller and finisher comb
  parts.push(box([4.4, 0.7, 1.1], C.steelDark, [0, 0.5, -3.4]))
  parts.push(box([4.5, 0.08, 1.2], C.rubber, [0, 0.12, -4.2], [-0.2, 0, 0]))
  parts.push(beam([0, 1.3, -2.6], [0, 0.8, -3.2], 0.25, C.steel))
  return buildProp(parts)
})

/** A little bleacher stand (3 tiers), seats along x, facing +Z. */
export const bleacherProp = lazy(() => {
  const parts: Part[] = []
  for (let i = 0; i < 3; i++) {
    parts.push(box([6, 0.1, 0.5], C.woodLight, [0, 0.5 + i * 0.5, 0.8 - i * 0.6]))
    parts.push(box([6, 0.45, 0.06], C.blue, [0, 0.25 + i * 0.5, 1.05 - i * 0.6]))
  }
  for (const x of [-2.9, 0, 2.9]) {
    parts.push(beam([x, 0, 1.1], [x, 0, -0.6], 0.1, C.steelDark))
    parts.push(beam([x, 0, -0.6], [x, 1.5, -0.6], 0.1, C.steelDark))
    parts.push(beam([x, 0, 1.1], [x, 1.5, -0.6], 0.08, C.steelDark))
  }
  parts.push(box([6, 0.06, 0.06], C.steelDark, [0, 2.2, -0.75]))
  return buildProp(parts)
})

/** A small sun lounger (deck chair). */
export const loungerProp = lazy(() => buildProp([box([0.6, 0.06, 1.2], C.woodLight, [0, 0.35, 0.15]), box([0.6, 0.06, 0.8], C.woodLight, [0, 0.62, -0.55], [-0.8, 0, 0]), ...both((s) => [box([0.05, 0.35, 0.05], C.woodDark, [s * 0.27, 0.17, 0.6]), box([0.05, 0.35, 0.05], C.woodDark, [s * 0.27, 0.17, -0.3])]), box([0.56, 0.04, 0.9], C.red, [0, 0.39, 0.2])]))

