/**
 * The animals of Rail Valley (crows on the wires, pigeons on the roundhouse, rabbits by the embankments, a
 * dog asleep by the signal box) and the smoke puff shared by every chimney. Feet at y = 0, facing +Z.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildProp, type Prop } from '../scatter'
import { B, Co, Cy, p, Sp } from './parts'

const INK = '#1c1c24'

/** a crow perched (on a wire: its feet are at y = 0) */
export const CROW: Prop = buildProp([
  p(Sp(0.1, 8, 6), INK, [0, 0.13, 0], [0.25, 0, 0], [0.78, 0.85, 1.5]),
  p(Sp(0.064, 8, 6), INK, [0, 0.22, 0.12]),
  p(Co(0.026, 0.085, 5), '#3a3a42', [0, 0.215, 0.21], [Math.PI / 2, 0, 0]),
  p(B(0.1, 0.02, 0.17), '#141418', [0, 0.1, -0.17], [0.45, 0, 0]),
  ...[-1, 1].map((s) => p(B(0.03, 0.02, 0.2), '#26262e', [s * 0.07, 0.15, -0.02], [0.2, 0, s * 0.2])),
  ...[-0.03, 0.03].map((x) => p(B(0.012, 0.07, 0.012), '#2b2a2e', [x, 0.035, 0.01])),
])

/** a crow in flight, wings raised */
export const CROW_FLY: Prop = buildProp([
  p(Sp(0.1, 8, 6), INK, [0, 0, 0], [0, 0, 0], [0.75, 0.7, 1.6]),
  p(Sp(0.062, 8, 6), INK, [0, 0.03, 0.16]),
  p(Co(0.024, 0.08, 5), '#3a3a42', [0, 0.03, 0.25], [Math.PI / 2, 0, 0]),
  p(B(0.12, 0.02, 0.18), '#141418', [0, 0, -0.2]),
  ...[-1, 1].map((s) => p(B(0.42, 0.018, 0.17), INK, [s * 0.22, 0.06, 0], [0, 0, s * 0.32])),
  ...[-1, 1].map((s) => p(B(0.2, 0.016, 0.12), '#141418', [s * 0.5, 0.17, -0.03], [0, 0.1 * s, s * 0.6])),
])

/** a town pigeon */
export const PIGEON: Prop = buildProp([
  p(Sp(0.09, 8, 6), '#8e93a2', [0, 0.11, 0], [0.2, 0, 0], [0.82, 0.82, 1.3]),
  p(Sp(0.052, 8, 6), '#7a7f90', [0, 0.19, 0.08]),
  p(Cy(0.045, 0.06, 0.05, 8), '#5f8f7e', [0, 0.16, 0.06]),
  p(Co(0.016, 0.04, 4), '#d8c8b0', [0, 0.185, 0.135], [Math.PI / 2, 0, 0]),
  p(B(0.08, 0.016, 0.13), '#5a5e6c', [0, 0.1, -0.14], [0.3, 0, 0]),
  ...[-1, 1].map((s) => p(B(0.02, 0.05, 0.14), '#6e7282', [s * 0.07, 0.13, -0.01])),
  ...[-0.025, 0.025].map((x) => p(B(0.012, 0.05, 0.012), '#c87070', [x, 0.025, 0.01])),
])

/** a brown hare sitting up */
export const RABBIT: Prop = buildProp([
  p(Sp(0.15, 9, 7), '#9c8670', [0, 0.15, -0.02], [0, 0, 0], [0.82, 0.9, 1.15]),
  p(Sp(0.09, 8, 6), '#a08a74', [0, 0.3, 0.12]),
  p(Sp(0.03, 6, 4), '#3a2a24', [0, 0.29, 0.21]),
  ...[-1, 1].map((s) => p(B(0.04, 0.2, 0.025), '#9c8670', [s * 0.035, 0.46, 0.08], [-0.25, 0, s * 0.12])),
  ...[-1, 1].map((s) => p(B(0.022, 0.16, 0.012), '#d8a8a0', [s * 0.035, 0.46, 0.095], [-0.25, 0, s * 0.12])),
  p(Sp(0.05, 6, 5), '#f4f1ea', [0, 0.12, -0.19]),
  ...[-1, 1].map((s) => p(Sp(0.05, 6, 4), '#8a7460', [s * 0.07, 0.04, 0.07], [0, 0, 0], [0.7, 0.5, 1.5])),
])

/** a collie curled up asleep, nose under its tail */
export const DOG: Prop = buildProp([
  p(Sp(0.3, 10, 7), '#6b4a32', [0, 0.17, 0], [0, 0, 0], [1.0, 0.55, 1.35]),
  p(Sp(0.18, 8, 6), '#efe6d8', [0.12, 0.16, 0.3], [0, 0, 0], [1, 0.6, 1]),
  p(Sp(0.14, 8, 6), '#6b4a32', [0.24, 0.14, 0.34], [0, 0.6, 0], [0.9, 0.75, 1.25]),
  p(Sp(0.07, 6, 5), '#efe6d8', [0.33, 0.1, 0.47], [0, 0.6, 0], [0.8, 0.7, 1.2]),
  p(Sp(0.03, 5, 4), '#1d1a18', [0.38, 0.11, 0.53]),
  ...[-1, 1].map((s) => p(B(0.08, 0.1, 0.03), '#4a3222', [0.24 + s * 0.08, 0.24, 0.28], [0.3, 0.6, s * 0.4])),
  p(Cy(0.07, 0.04, 0.5, 6), '#6b4a32', [-0.12, 0.13, 0.42], [Math.PI / 2, 0, 1.2]),
  p(Sp(0.06, 6, 5), '#efe6d8', [0.06, 0.12, 0.55]),
  p(B(0.42, 0.06, 0.62), '#7a3a2a', [0, 0.03, 0.06]),
])

/**
 * One smoke / steam puff (instanced, opaque, smooth-shaded): a soft cauliflower billow of four round lobes,
 * so each puff has a lumpy outline from every side; it is turned and squashed per instance.
 */
export const PUFF = (() => {
  const lobes: [number, number, number, number][] = [
    [1, 0, 0, 0],
    [0.72, 0.7, -0.18, 0.2],
    [0.68, -0.62, -0.12, -0.28],
    [0.6, 0.15, 0.36, -0.5],
  ]
  const g = mergeGeometries(lobes.map(([r, x, y, z]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)), false)!
  return g.scale(0.85, 0.85, 0.85)
})()
