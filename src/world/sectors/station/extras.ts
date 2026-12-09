/**
 * Smaller one-off builds for Rail Valley: the gateway over the spoke path, the timber footbridge across the
 * gully, the planked farm crossing, the campfire under the viaduct, and a helper that re-poses a whole
 * built prop (for the derailed wagon lying on its side).
 */
import * as THREE from 'three'
import { groundHeight } from '../../shape'
import { buildProp, type Part, type Prop, type Shape } from '../scatter'
import { gullyU, wX, wZ } from '../biomes/station'
import { alongX, alongZ, B, Co, Cy, g, p, Sp, type V3 } from './parts'
import { PAL } from './props'
import { RAIL_TOP } from './track'

/** A copy of a built prop with its geometry moved/rotated (keeps the vertex colours). */
export function transformProp(prop: Prop, pos: V3, rot: V3): Prop {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1))
  const tf = (geo: THREE.BufferGeometry | null) => {
    if (!geo) return null
    const c = geo.clone()
    c.applyMatrix4(m)
    c.computeBoundingSphere()
    return c
  }
  return { solid: tf(prop.solid), glow: tf(prop.glow) }
}

// ---------------------------------------------------------------------------------------------------------
// The gateway: brick piers and a lattice girder over the spoke path, with the valley's name board (local +Z
// faces the tree; X runs across the path).

/** the name board is bolted to both faces of the lattice girder (its underside 5 m up, clear of the path) */
export const GATE = { half: 5.4, boardY: 5.7, boardW: 6.6, boardZ: 0.42 }

export function gatewayProp(): Prop {
  const parts: Part[] = []
  const H = 6.2
  for (const s of [-1, 1]) {
    const x = s * GATE.half
    parts.push(p(B(1.4, H, 1.4), PAL.brick, [x, H / 2, 0]))
    for (let k = 1; k < 8; k++) parts.push(p(B(1.42, 0.06, 1.42), PAL.brickDark, [x, k * 0.75, 0]))
    parts.push(p(B(1.7, 0.4, 1.7), '#d8cfc0', [x, 0.2, 0]))
    parts.push(p(B(1.7, 0.3, 1.7), '#d8cfc0', [x, H + 0.15, 0]))
    parts.push(p(Co(0.75, 0.6, 4), PAL.slate, [x, H + 0.6, 0], [0, Math.PI / 4, 0]))
    // a lamp on each pier, facing the path
    parts.push(p(B(0.08, 0.08, 0.7), '#2f3036', [x - s * 0.7, 3.4, 0.45]))
    parts.push(p(B(0.34, 0.46, 0.34), '#2f3036', [x - s * 0.7, 3.15, 0.8]))
    parts.push(g(B(0.24, 0.32, 0.24), '#ffc979', [x - s * 0.7, 3.15, 0.8], 3.0))
    // a little semaphore doll on top of each pier
    parts.push(p(B(0.16, 2.2, 0.16), '#ebe8e0', [x, H + 1.4, 0]))
    parts.push(p(B(1.1, 0.22, 0.05), '#c8302a', [x + s * 0.6, H + 2.1, 0.12], [0, 0, s > 0 ? 0 : -0.6]))
    parts.push(g(Cy(0.08, 0.08, 0.05, 8), s > 0 ? PAL.red : PAL.greenLamp, [x, H + 1.9, 0.12], 3.2, alongZ))
  }
  // lattice girder between the piers
  const L = GATE.half * 2 - 1.4
  for (const y of [5.0, 6.35]) for (const z of [-0.3, 0.3]) parts.push(p(B(L, 0.22, 0.12), '#3a4a44', [0, y, z]))
  for (let i = 0; i <= 8; i++) {
    const x = -L / 2 + (L * i) / 8
    for (const z of [-0.3, 0.3]) parts.push(p(B(0.1, 1.35, 0.08), '#3a4a44', [x, 5.67, z]))
    if (i < 8) for (const z of [-0.3, 0.3]) parts.push(p(B(0.07, 1.6, 0.06), '#465a52', [x + L / 16, 5.67, z], [0, 0, (i % 2 ? 1 : -1) * 0.82]))
  }
  parts.push(p(B(L + 0.2, 0.08, 0.72), '#2e3a34', [0, 6.5, 0]))
  // the name board on each face of the girder, with bolt heads at its corners
  const bw = GATE.boardW
  for (const s of [-1, 1]) {
    parts.push(p(B(bw + 0.3, 1.35, 0.1), '#ece4cf', [0, GATE.boardY, s * GATE.boardZ]))
    parts.push(p(B(bw, 1.1, 0.04), PAL.green, [0, GATE.boardY, s * (GATE.boardZ + 0.06)]))
    for (const x of [-bw / 2 + 0.25, bw / 2 - 0.25]) for (const y of [-0.42, 0.42]) parts.push(p(B(0.08, 0.08, 0.04), '#c9a23a', [x, GATE.boardY + y, s * (GATE.boardZ + 0.08)]))
  }
  return buildProp(parts)
}

// ---------------------------------------------------------------------------------------------------------
// The footbridge across the gully (world frame; origin at its middle)

export function footbridge(v: number): { prop: Prop; colliders: Shape[]; pos: V3; ends: [number, number][] } {
  const uc = gullyU(v)
  const at = (u: number) => groundHeight(wX(u, v), wZ(u, v))
  // walk out from the middle until the ground comes back up to the rim
  const rim = Math.min(at(uc - 16), at(uc + 16))
  const deck = rim + 0.18
  let ua = uc, ub = uc
  while (ua > uc - 22 && at(ua) < deck - 0.22) ua -= 0.5
  while (ub < uc + 22 && at(ub) < deck - 0.22) ub += 0.5
  ua -= 1.2
  ub += 1.2
  const ox = wX(uc, v), oz = wZ(uc, v)
  const dirX = wX(1, 0), dirZ = wZ(1, 0) // +u in world
  const yaw = Math.atan2(dirX, dirZ) // local +Z runs along the bridge (outward)
  const L = ub - ua
  const mid = (ua + ub) / 2 - uc
  const parts: Part[] = []
  const colliders: Shape[] = []
  const local = (du: number): [number, number] => [du * dirX, du * dirZ]
  // deck planks
  const n = Math.round(L / 0.42)
  for (let i = 0; i < n; i++) {
    const du = ua - uc + (L * (i + 0.5)) / n
    const [x, z] = local(du)
    parts.push(p(B(1.9, 0.1, 0.36), i % 3 ? '#7a5a40' : '#6b4e38', [x, deck - 0.05, z], [0, yaw, 0]))
  }
  for (const s of [-1, 1]) {
    const [sx, sz] = [Math.cos(yaw) * s * 0.85, -Math.sin(yaw) * s * 0.85]
    const [mx, mz] = local(mid)
    parts.push(p(B(0.22, 0.36, L), '#5a4636', [mx + sx, deck - 0.28, mz + sz], [0, yaw, 0]))
    // handrail posts and rails
    for (let du = ua - uc + 0.3; du < ub - uc; du += 2) {
      const [x, z] = local(du)
      parts.push(p(B(0.1, 1.05, 0.1), '#5a4636', [x + sx * 1.05, deck + 0.5, z + sz * 1.05], [0, yaw, 0]))
    }
    for (const y of [0.55, 1.0]) parts.push(p(B(0.07, 0.08, L), '#6b5040', [mx + sx * 1.05, deck + y, mz + sz * 1.05], [0, yaw, 0]))
    colliders.push({ kind: 'box', x: ox + mx + sx * 1.1, y: deck + 0.55, z: oz + mz + sz * 1.1, hx: 0.08, hy: 0.6, hz: L / 2, ry: yaw })
  }
  {
    const [mx, mz] = local(mid)
    colliders.push({ kind: 'box', x: ox + mx, y: deck - 0.2, z: oz + mz, hx: 1.0, hy: 0.2, hz: L / 2, ry: yaw })
  }
  // timber bents down to the gully floor
  for (let du = ua - uc + 4.5; du < ub - uc - 3; du += 5.2) {
    const g0 = at(uc + du)
    const h = deck - g0
    if (h < 1.4) continue
    const [x, z] = local(du)
    for (const s of [-1, 1]) {
      const [sx, sz] = [Math.cos(yaw) * s, -Math.sin(yaw) * s]
      parts.push(p(B(0.26, h + 0.3, 0.26), '#5a4636', [x + sx * (0.8 + h * 0.05), g0 + h / 2 - 0.3, z + sz * (0.8 + h * 0.05)], [0, yaw, -s * 0.05]))
    }
    for (let y = g0 + 1.2; y < deck - 0.6; y += 2.2) parts.push(p(B(2.0 + (deck - y) * 0.1, 0.16, 0.16), '#4e3c2f', [x, y, z], [0, yaw, 0]))
    const blen = Math.hypot(1.8, h - 0.8)
    parts.push(p(B(0.12, blen, 0.12), '#4e3c2f', [x, g0 + h / 2, z], [0, yaw, -Math.atan2(1.8, h - 0.8)]))
    // (the legs splay out to about 0.94 + 0.075·h at the top)
    colliders.push({ kind: 'box', x: ox + x, y: g0 + h / 2, z: oz + z, hx: 0.9 + h * 0.075, hy: h / 2, hz: 0.2, ry: yaw })
  }
  const ends: [number, number][] = [
    [wX(ua - 0.5, v), wZ(ua - 0.5, v)],
    [wX(ub + 0.5, v), wZ(ub + 0.5, v)],
  ]
  return { prop: buildProp(parts), colliders, pos: [ox, 0, oz], ends }
}

// ---------------------------------------------------------------------------------------------------------
// The farm crossing: planks laid between and beside the rails (local +Z along the track)

export const CROSSING_BOARDS: Prop = buildProp([
  ...[-0.5, -0.17, 0.17, 0.5].map((x) => p(B(0.3, 0.08, 4.4), '#7a6048', [x, RAIL_TOP - 0.05, 0])),
  ...[-1, 1].flatMap((s) => [0.95, 1.3, 1.65].map((x) => p(B(0.33, 0.08, 4.4), '#6e5440', [s * x, RAIL_TOP - 0.05, 0]))),
  ...[-1, 1].flatMap((s) => [-2.0, 2.0].map((z) => p(B(1.6, 0.18, 0.18), '#5a4636', [s * 1.3, RAIL_TOP - 0.15, z]))),
])

// ---------------------------------------------------------------------------------------------------------
// The campfire under the viaduct: a barrel fire, a bedroll, a log seat, a tin cup, a kettle (local frame)

export const CAMP: Prop = buildProp([
  p(Cy(0.36, 0.34, 0.95, 12), '#7a3a26', [0, 0.47, 0]),
  ...[0.15, 0.55, 0.9].map((y) => p(Cy(0.375, 0.375, 0.06, 12), '#4a2a1e', [0, y, 0])),
  ...[0, 1.6, 3.2, 4.8].map((a) => g(B(0.12, 0.1, 0.04), '#ff8a3a', [Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36], 3.0, [0, -a + Math.PI / 2, 0])),
  p(B(0.9, 0.05, 0.06), '#2b2a2e', [0, 0.97, 0]),
  p(Cy(0.11, 0.13, 0.2, 8), '#3a3a40', [0.18, 1.07, 0]),
  p(Cy(0.02, 0.02, 0.14, 4), '#3a3a40', [0.31, 1.12, 0], [0, 0, 1.0]),
  // bedroll on a groundsheet
  p(B(0.9, 0.04, 2.0), '#5a5e3e', [-1.5, 0.02, -0.4], [0, 0.3, 0]),
  p(Cy(0.24, 0.24, 1.6, 10), '#6a4a3a', [-1.5, 0.26, -0.4], [Math.PI / 2, 0.3, 0]),
  ...[-0.4, 0.4].map((z) => p(Cy(0.245, 0.245, 0.08, 10), '#8a6a4a', [-1.5 + Math.sin(0.3) * z, 0.26, -0.4 + Math.cos(0.3) * z], [Math.PI / 2, 0.3, 0])),
  p(Sp(0.22, 8, 6), '#c9bc9c', [-1.3, 0.2, 0.5], [0, 0, 0], [1.2, 0.7, 0.9]),
  // log seat, tin cup, a little stack of firewood
  p(Cy(0.22, 0.24, 1.6, 9), '#6b5040', [1.1, 0.22, 0.6], [0, 0.5, Math.PI / 2]),
  p(Cy(0.05, 0.045, 0.1, 8), '#b9bec6', [0.9, 0.49, 0.72]),
  ...[0, 1, 2, 3].map((i) => p(Cy(0.08, 0.08, 0.7, 6), '#7a5a44', [0.6 + (i % 2) * 0.17, 0.08 + Math.floor(i / 2) * 0.15, -1.0], alongX)),
])
/** the fire's glowing top (drawn separately so it can flicker), local to CAMP */
export const CAMP_FIRE: Prop = buildProp([g(Sp(0.28, 8, 5), '#ffb050', [0, 0, 0], 3.6, [0, 0, 0], [1, 0.5, 1]), g(Co(0.18, 0.5, 6), '#ff7a28', [0, 0.25, 0], 3.2)])
export const CAMP_FIRE_Y = 1.0
