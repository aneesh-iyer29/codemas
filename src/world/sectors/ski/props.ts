/**
 * The ski sector's instanced prop library: alpine firs, rock outcrops and all the piste furniture (marker
 * poles, safety nets, slalom gates, snow cannons, signposts, racks, boards, benches, fences...). Each is a
 * buildProp() made once and drawn with <PropInstances>; y = 0 is where it meets the ground.
 */
import * as THREE from 'three'
import { roughen } from '../../materials'
import { buildProp, type Part } from '../scatter'
import { ball, both, box, C, cable, cone, cyl, domeGeo, rod, type V3 } from './parts'

const lazy = <T,>(make: () => T) => {
  let v: T | null = null
  return () => (v ??= make())
}

// ---------------------------------------------------------------------------------------------------------
// Trees and rocks

/** A tall, narrow alpine fir (~17 m at scale 1): a trunk and stacked tiers, snow on the lower boughs. */
export const firProp = lazy(() => {
  const parts: Part[] = [cyl(0.34, 2.6, C.trunk, [0, 1.1, 0], [0, 0, 0], 6, 0.6)]
  const tiers = 7
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1)
    const R = 2.8 * (1 - t * 0.74)
    const h = 3.0 * (1 - t * 0.32)
    const y0 = 1.5 + t * 12.6
    parts.push(cone(R, h, i % 2 ? C.firLight : C.fir, [0, y0 + h / 2, 0], [0, i * 0.9, 0], 7))
  }
  parts.push(cone(0.32, 1.6, C.fir, [0, 17.1, 0], [0, 0, 0], 5))
  return buildProp(parts)
})

/** A cheap fir for the hills beyond the play area. */
export const firFarProp = lazy(() => {
  const parts: Part[] = []
  for (let i = 0; i < 4; i++) {
    const t = i / 3
    const R = 2.9 * (1 - t * 0.7)
    const h = 4.4 * (1 - t * 0.3)
    parts.push(cone(R, h, i % 2 ? C.firLight : C.fir, [0, 1 + t * 11 + h / 2, 0], [0, i, 0], 6))
  }
  return buildProp(parts)
})

/** A jagged rock crag (snow settles on its tops). */
export const cragProp = lazy(() => {
  const g = roughen(new THREE.IcosahedronGeometry(1, 2), 0.24, 1.7, 7)
  g.scale(1.25, 1.05, 0.95)
  const g2 = roughen(new THREE.IcosahedronGeometry(1, 1), 0.2, 2.2, 3)
  return buildProp([
    { geo: g, color: C.rock, pos: [0, 0.55, 0] },
    { geo: g2, color: C.rockDark, pos: [0.9, 0.25, 0.5], scale: [0.6, 0.55, 0.6] },
    { geo: g2, color: C.rockLight, pos: [-0.8, 0.15, -0.4], scale: [0.45, 0.4, 0.5], rot: [0, 1, 0] },
  ])
})

/** A low, layered rock slab (rock bands on the ridges). */
export const slabProp = lazy(() => {
  const g = roughen(new THREE.BoxGeometry(2, 0.8, 1.4, 4, 2, 3), 0.12, 1.4, 11)
  const g2 = roughen(new THREE.BoxGeometry(1.4, 0.6, 1.1, 3, 2, 2), 0.1, 1.8, 5)
  return buildProp([
    { geo: g, color: C.rock, pos: [0, 0.25, 0] },
    { geo: g2, color: C.rockLight, pos: [0.4, 0.7, 0.1], rot: [0, 0.4, 0.05] },
  ])
})

// ---------------------------------------------------------------------------------------------------------
// On the runs

/** Piste marker pole (white: tinted per instance by the run's grade colour), with a reflective band. */
export const markerProp = lazy(() =>
  buildProp([cyl(0.045, 2.0, C.white, [0, 0.95, 0], [0, 0, 0], 6), cyl(0.052, 0.3, '#ffd9a0', [0, 1.75, 0], [0, 0, 0], 6), cyl(0.08, 0.06, C.white, [0, 1.95, 0], [0, 0, 0], 6)]),
)

/** One 6 m bay of orange safety net on poles (along run edges and around towers). */
export const netProp = lazy(() => {
  const parts: Part[] = []
  for (const x of [-3, 3]) parts.push(cyl(0.05, 1.9, C.steelDark, [x, 0.9, 0], [0, 0, 0], 5))
  for (let i = 0; i < 4; i++) parts.push(box([6, 0.04, 0.03], C.orange, [0, 0.35 + i * 0.42, 0]))
  for (let i = 0; i < 13; i++) parts.push(box([0.035, 1.4, 0.03], C.orange, [-2.8 + i * (5.6 / 12), 0.98, 0]))
  return buildProp(parts)
})

/** A giant-slalom gate: two poles and a panel (white: tinted red or blue per instance). */
export const gateProp = lazy(() =>
  buildProp([
    cyl(0.03, 1.9, C.white, [-0.45, 0.9, 0], [0, 0, 0], 5),
    cyl(0.03, 1.9, C.white, [0.45, 0.9, 0], [0, 0, 0], 5),
    box([0.86, 0.72, 0.02], C.white, [0, 1.42, 0]),
    box([0.86, 0.04, 0.025], '#dddddd', [0, 1.06, 0]),
  ]),
)

/** A short kids' slalom pole with a pennant (tinted per instance). */
export const miniGateProp = lazy(() => buildProp([cyl(0.025, 1.0, C.white, [0, 0.45, 0], [0, 0, 0], 5), box([0.02, 0.22, 0.3], C.white, [0, 0.82, 0.16])]))

/** Traffic cone. */
export const coneProp = lazy(() =>
  buildProp([box([0.42, 0.04, 0.42], C.orange, [0, 0.02, 0]), cone(0.16, 0.55, C.orange, [0, 0.3, 0], [0, 0, 0], 8), cyl(0.105, 0.09, C.white, [0, 0.3, 0], [0, 0, 0], 8, 0.85)]),
)

/** A fan snow cannon on a lance tower, barrel aimed down the run (local +Z). */
export const cannonProp = lazy(() => {
  const parts: Part[] = [
    box([1.1, 0.25, 1.1], C.concrete, [0, 0.1, 0]),
    cyl(0.1, 3.4, C.steel, [0, 1.8, 0], [0, 0, 0], 6),
    box([0.5, 0.4, 0.5], C.steelDark, [0, 3.45, 0]),
  ]
  const tilt = -0.42
  const bc: V3 = [0, 3.9, 0.35]
  parts.push(cyl(0.62, 1.5, C.yellow, bc, [Math.PI / 2 + tilt, 0, 0], 12))
  parts.push(cyl(0.66, 0.12, C.steelDark, [0, 3.9 + Math.sin(-tilt) * 0.76, 0.35 + Math.cos(tilt) * 0.76], [Math.PI / 2 + tilt, 0, 0], 12))
  parts.push(cyl(0.5, 0.06, C.rubber, [0, 3.9 + Math.sin(-tilt) * 0.8, 0.35 + Math.cos(tilt) * 0.8], [Math.PI / 2 + tilt, 0, 0], 10))
  parts.push(rod([0, 0.3, 0], [0.9, 0.05, -0.6], 0.04, C.rubber, 4))
  parts.push(box([0.3, 0.45, 0.2], C.steelDark, [0.15, 1.3, 0.1]))
  return buildProp(parts)
})

/** Where a cannon's spray leaves the barrel (prop-local). */
export const CANNON_MOUTH: V3 = [0, 4.25, 1.1]

/** A run signpost: a timber post with three arrow boards in the run colours (blue, red, black). */
export const signpostProp = lazy(() => {
  const parts: Part[] = [cyl(0.09, 2.7, C.woodDark, [0, 1.3, 0], [0, 0, 0], 6)]
  const boards: [string, number, number][] = [
    [C.blue, 2.3, 1],
    [C.red, 1.85, -1],
    [C.black, 1.4, 1],
  ]
  for (const [col, y, dir] of boards) {
    parts.push(box([1.3, 0.3, 0.05], C.woodLight, [dir * 0.7, y, 0.08]))
    parts.push(box([0.22, 0.22, 0.05], C.woodLight, [dir * 1.35, y, 0.08], [0, 0, Math.PI / 4]))
    parts.push(box([0.9, 0.14, 0.02], col, [dir * 0.65, y, 0.115]))
    parts.push(box([0.13, 0.13, 0.02], col, [dir * 1.3, y, 0.115], [0, 0, Math.PI / 4]))
  }
  return buildProp(parts)
})

/** Avalanche warning sign: a yellow diamond with a black border and slope symbol. */
export const avalancheSignProp = lazy(() =>
  buildProp([
    cyl(0.05, 2.2, C.steel, [0, 1.1, 0], [0, 0, 0], 6),
    box([0.84, 0.84, 0.04], C.black, [0, 1.9, 0.06], [0, 0, Math.PI / 4]),
    box([0.72, 0.72, 0.04], C.yellow, [0, 1.9, 0.075], [0, 0, Math.PI / 4]),
    box([0.42, 0.06, 0.02], C.black, [0, 1.78, 0.1], [0, 0, 0.55]),
    ball(0.06, C.black, [-0.08, 1.98, 0.1]),
    ball(0.05, C.black, [0.1, 1.93, 0.1]),
  ]),
)

/** Trail map board under a little roof. */
export const mapBoardProp = lazy(() => {
  const parts: Part[] = []
  for (const x of [-0.95, 0.95]) parts.push(cyl(0.07, 2.6, C.woodDark, [x, 1.3, 0], [0, 0, 0], 6))
  parts.push(box([2.1, 1.35, 0.08], C.woodDark, [0, 1.75, 0]))
  parts.push(box([1.9, 1.15, 0.03], '#eef4ff', [0, 1.75, 0.055]))
  // the mountain: a pale triangle, fir dots, three coloured runs and a lift line
  parts.push(box([1.0, 1.0, 0.02], '#cfdcef', [0, 1.62, 0.07], [0, 0, Math.PI / 4]))
  for (let i = 0; i < 9; i++) parts.push(ball([0.05, 0.05, 0.01], C.fir, [-0.75 + (i % 5) * 0.36 + (i > 4 ? 0.17 : 0), 1.3 + (i > 4 ? 0.25 : 0), 0.08]))
  parts.push(box([0.05, 0.9, 0.012], C.blue, [-0.32, 1.72, 0.085], [0, 0, 0.35]))
  parts.push(box([0.05, 0.85, 0.012], C.red, [0.28, 1.72, 0.085], [0, 0, -0.32]))
  parts.push(box([0.05, 0.62, 0.012], C.black, [0.62, 1.66, 0.085], [0, 0, -0.6]))
  parts.push(box([0.02, 0.9, 0.012], C.chair, [0, 1.75, 0.085]))
  parts.push(box([2.4, 0.08, 0.7], C.wood, [0, 2.56, 0.05], [0.2, 0, 0]))
  return buildProp(parts)
})

/** Ski rack with a row of skis and poles (colours baked in). */
export const skiRackProp = lazy(() => {
  const parts: Part[] = []
  for (const x of [-1.5, 1.5]) parts.push(box([0.1, 1.1, 0.1], C.woodDark, [x, 0.55, 0]))
  parts.push(box([3.2, 0.09, 0.12], C.woodDark, [0, 1.05, 0]))
  parts.push(box([3.2, 0.1, 0.16], C.woodDark, [0, 0.12, 0.42]))
  const cols = [C.red, C.blue, C.yellow, C.white, C.green, C.orange, C.purple, C.red]
  cols.forEach((col, i) => parts.push(box([0.085, 1.65, 0.025], col, [-1.25 + i * 0.32, 0.8, 0.24], [-0.28, 0, (i % 3) * 0.03 - 0.03])))
  for (let i = 0; i < 4; i++) parts.push(cyl(0.015, 1.3, C.steelLight, [1.0 + (i % 2) * 0.14 - 2.6 * (i > 1 ? 1 : 0), 0.65, 0.2], [-0.25, 0, (i - 1.5) * 0.05], 4))
  return buildProp(parts)
})

/** A snowboard stuck upright in the snow (white: tinted per instance) with dark bindings. */
export const boardProp = lazy(() => {
  const g = new THREE.CapsuleGeometry(0.14, 1.2, 3, 8)
  return buildProp([
    { geo: g, color: C.white, pos: [0, 0.6, 0], scale: [1, 1, 0.12] },
    box([0.22, 0.06, 0.06], C.rubber, [0, 0.95, 0.03]),
    box([0.22, 0.06, 0.06], C.rubber, [0, 0.45, 0.03]),
  ])
})

/** A pair of skis crossed in the snow with poles. */
export const crossedSkisProp = lazy(() =>
  buildProp([
    box([0.09, 1.7, 0.03], C.red, [0, 0.75, 0], [0, 0, 0.32]),
    box([0.09, 1.7, 0.03], C.red, [0, 0.75, 0.04], [0, 0, -0.32]),
    cyl(0.014, 1.25, C.steelLight, [0.35, 0.6, -0.1], [0.1, 0, -0.12], 4),
    cyl(0.014, 1.25, C.steelLight, [-0.35, 0.6, -0.1], [0.1, 0, 0.12], 4),
  ]),
)

/** Wooden bench. */
export const benchProp = lazy(() =>
  buildProp([
    box([1.8, 0.07, 0.42], C.woodLight, [0, 0.46, 0]),
    box([1.8, 0.34, 0.06], C.woodLight, [0, 0.74, -0.2], [-0.12, 0, 0]),
    ...both((s) => [box([0.08, 0.46, 0.4], C.woodDark, [s * 0.75, 0.23, 0]), box([0.08, 0.5, 0.06], C.woodDark, [s * 0.75, 0.68, -0.21], [-0.12, 0, 0])]),
  ]),
)

/** Picnic table with its two benches. */
export const picnicProp = lazy(() =>
  buildProp([
    box([2.0, 0.07, 0.85], C.woodLight, [0, 0.76, 0]),
    box([2.0, 0.06, 0.3], C.woodLight, [0, 0.45, 0.68]),
    box([2.0, 0.06, 0.3], C.woodLight, [0, 0.45, -0.68]),
    ...both((s) => [box([0.07, 0.95, 0.07], C.woodDark, [s * 0.8, 0.42, 0.3], [0.55, 0, 0]), box([0.07, 0.95, 0.07], C.woodDark, [s * 0.8, 0.42, -0.3], [-0.55, 0, 0]), box([0.07, 0.07, 1.7], C.woodDark, [s * 0.8, 0.4, 0])]),
  ]),
)

/** Wooden snow fence: posts, two rails and vertical slats (one 4 m bay). */
export const snowFenceProp = lazy(() => {
  const parts: Part[] = [cyl(0.07, 1.6, C.woodDark, [-2, 0.75, 0], [0, 0, 0.0], 5), cyl(0.07, 1.6, C.woodDark, [2, 0.75, 0], [0, 0, 0], 5)]
  for (const y of [0.45, 1.2]) parts.push(box([4, 0.06, 0.05], C.woodDark, [0, y, -0.05]))
  for (let i = 0; i < 16; i++) parts.push(box([0.11, 1.35, 0.025], i % 2 ? C.wood : C.woodLight, [-1.85 + i * 0.247, 0.78, 0]))
  return buildProp(parts)
})

/** Emergency toboggan box: a red chest with a white cross, on short legs. */
export const tobogganBoxProp = lazy(() =>
  buildProp([
    ...both((s) => [box([0.08, 0.3, 0.08], C.woodDark, [s * 0.55, 0.15, 0.25]), box([0.08, 0.3, 0.08], C.woodDark, [s * 0.55, 0.15, -0.25])]),
    box([1.3, 0.62, 0.66], C.red, [0, 0.6, 0]),
    box([1.38, 0.08, 0.74], '#b52e2e', [0, 0.95, 0], [0.04, 0, 0]),
    box([0.42, 0.12, 0.02], C.white, [0, 0.62, 0.34]),
    box([0.12, 0.42, 0.02], C.white, [0, 0.62, 0.34]),
    box([1.2, 0.06, 0.4], '#c9a07a', [0, 0.25, 0.55], [0.5, 0, 0]),
  ]),
)

/** Rope line on posts with pennants (one 5 m bay: a post at the origin and the rope to the next). */
export const buntingProp = lazy(() => {
  const parts: Part[] = [cyl(0.05, 1.3, C.white, [0, 0.62, 0], [0, 0, 0], 5), cyl(0.07, 0.08, C.red, [0, 1.28, 0], [0, 0, 0], 5)]
  parts.push(...cable([0, 1.22, 0], [5, 1.22, 0], 0.18, 0.012, '#e9e2d4', 5))
  const cols = [C.red, C.yellow, C.blue, C.green, C.orange]
  for (let i = 0; i < 5; i++) {
    const t = (i + 0.5) / 5
    const y = 1.22 - 0.18 * 4 * t * (1 - t)
    parts.push(cone(0.1, 0.24, cols[i], [t * 5, y - 0.13, 0], [Math.PI, 0, 0], 3))
  }
  return buildProp(parts)
})

/** Wind sock on a mast (orange and white bands, drooping out along local +Z). */
export const windsockProp = lazy(() => {
  const parts: Part[] = [cyl(0.07, 5.4, C.steelLight, [0, 2.7, 0], [0, 0, 0], 6), torusGeoPart([0, 5.25, 0.15], 0.24)]
  for (let i = 0; i < 4; i++) {
    const r = 0.24 - i * 0.04
    parts.push(cyl(r, 0.5, i % 2 ? C.white : C.orange, [0, 5.2 - i * 0.12, 0.45 + i * 0.48], [Math.PI / 2 + 0.25, 0, 0], 8, (r - 0.04) / r))
  }
  return buildProp(parts)
})
function torusGeoPart(pos: V3, r: number): Part {
  return { geo: new THREE.TorusGeometry(1, 0.08, 4, 10), color: C.steelLight, pos, rot: [0, 0, 0], scale: [r, r, r] }
}

/** Lamp post with a lantern (glows). */
export const lampProp = lazy(() =>
  buildProp([
    cyl(0.16, 0.3, C.black, [0, 0.15, 0], [0, 0, 0], 8),
    cyl(0.06, 3.4, C.black, [0, 1.8, 0], [0, 0, 0], 6),
    box([0.42, 0.06, 0.42], C.black, [0, 3.55, 0]),
    cone(0.34, 0.3, C.black, [0, 4.15, 0], [0, 0, 0], 4),
    box([0.3, 0.5, 0.3], '#ffcf8a', [0, 3.82, 0], [0, 0, 0], { glow: true, intensity: 2.6 }),
    ...both((s) => [box([0.04, 0.55, 0.04], C.black, [s * 0.17, 3.82, 0.17]), box([0.04, 0.55, 0.04], C.black, [s * 0.17, 3.82, -0.17])]),
  ]),
)

/** A mogul: a soft groomed bump (the snowy material whitens its top). */
export const mogulProp = lazy(() => buildProp([{ geo: domeGeo(10), color: '#dfe7f6', scale: [1.5, 0.8, 1.3] }]))

/** A first-aid sled (akja) leaning on its end. */
export const akjaProp = lazy(() =>
  buildProp([box([0.7, 0.12, 2.0], C.red, [0, 0.9, 0], [1.2, 0, 0]), box([0.75, 0.3, 0.06], C.red, [0, 0.4, 0.45], [1.2, 0, 0]), box([0.3, 0.05, 0.3], C.white, [0, 1.0, 0.38], [1.2, 0, 0])]),
)

/** Spare: a little hand-built kicker shovel (blade + handle), for vignettes. */
export function shovelParts(pos: V3, rot: V3): Part[] {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))
  const p = (v: V3): V3 => {
    const w = new THREE.Vector3(...v).applyMatrix4(m)
    return [w.x, w.y, w.z]
  }
  return [rod(p([0, 0.1, 0]), p([0, 1.1, 0]), 0.025, C.woodLight, 5), box([0.26, 0.32, 0.03], C.red, p([0, -0.05, 0]), rot), box([0.16, 0.04, 0.04], C.black, p([0, 1.12, 0]), rot)]
}

