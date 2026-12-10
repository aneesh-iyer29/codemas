/**
 * Little stories placed around the Frost Kingdom: the sword in the ice, a picnic glazed in ice, the snow
 * queen's abandoned sleigh with its frozen reins, a skating lane between two towers, an ice sculptor's workbench
 * with a half-carved swan, a crown resting on an ice cushion before the spires, a treasure chest frozen into a
 * crevasse floor.
 */
import { CREVASSES, OUT, SITES } from '../biomes/castle'
import { block, box, column, cone, crystal, cyl, dome, extrude, icicles, octa, sphere, torus, tube } from './geo'
import { type Ctx, crevassePoint, push } from './landmarks'
import { PAL, PALE } from './props'
import { local, meshY, rng, YAW_OUT, yawTo } from './util'
import { ribbon } from './sheets'
import * as THREE from 'three'

const toPath = (x: number, z: number) => {
  // yaw that faces the spoke path (the nearest point of the centre line)
  const u = x * OUT[0] + z * OUT[1]
  return yawTo(x, z, OUT[0] * u, OUT[1] * u)
}

// ---------------------------------------------------------------------------------------------------------

export function swordInIce(cx: Ctx) {
  const s = SITES.sword
  const y0 = meshY(s.x, s.z)
  const yaw = toPath(s.x, s.z)
  const b = cx.ice
  const rand = rng(303)
  b.at(s.x, y0 - 0.1, s.z, yaw, () => {
    b.add(column(1.9, 0.35, 6), PAL.glacier, { flat: true })
    b.add(column(1.45, 0.35, 6), PAL.ice, { pos: [0, 0.35, 0], top: PAL.iceLite, flat: true })
    // the sword plunged into a block of clear ice (the block is see-through: the blade shows inside it)
    b.add(box(0.14, 1.5, 0.04), '#e8eef6', { pos: [0, 2.2, 0], rot: [0, 0.4, 0.06] })
    b.add(box(0.06, 1.0, 0.02), '#f4f8fc', { pos: [0, 1.15, 0], rot: [0, 0.4, 0.06] })
    b.add(box(0.75, 0.1, 0.14), PAL.gold, { pos: [-0.05, 2.95, 0], rot: [0, 0.4, 0.06] })
    b.add(cyl(0.05, 0.05, 0.42, 6), PAL.royal, { pos: [-0.06, 3.2, 0], rot: [0, 0, 0.06] })
    // a ring of crystals keeping watch
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3
      const h = 0.8 + rand() * 1.3
      b.add(crystal(1, 1, 0.45, 0.9), PAL.deep, { pos: [Math.sin(a) * 2.5, 0, Math.cos(a) * 2.5], rot: [Math.cos(a) * 0.35, rand() * 2, -Math.sin(a) * 0.35], scale: [0.22, h, 0.22], top: PAL.cyan, flat: true })
    }
  })
  cx.clear.at(s.x, y0 - 0.1, s.z, yaw, () => cx.clear.add(box(1.25, 1.1, 1.25), '#5d9fd8', { pos: [0, 1.25, 0], rot: [0.05, 0.4, -0.04], top: '#a8dcf6', flat: true }))
  const pom = local(s.x, y0 - 0.1, s.z, yaw, -0.08, 3.46, 0)
  cx.glow.add(sphere(0.11, 8, 6), PAL.cyan, { pos: pom, glow: true, intensity: 3 })
  cx.glow.add(cyl(1.75, 1.75, 0.03, 20), '#7fdcff', { pos: [s.x, y0 + 0.05, s.z], glow: true, intensity: 0.28 })
  cx.shapes.push({ kind: 'cyl', x: s.x, y: y0 + 0.9, z: s.z, r: 1.5, hh: 0.9 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.8
    push(cx, 'flowers', { x: s.x + Math.sin(a) * 3.6, y: meshY(s.x + Math.sin(a) * 3.6, s.z + Math.cos(a) * 3.6), z: s.z + Math.cos(a) * 3.6, ry: a, color: i % 2 ? '#bff4ff' : '#d6c4ff' })
  }
}

// ---------------------------------------------------------------------------------------------------------

export function frozenPicnic(cx: Ctx) {
  const s = SITES.picnic
  const y0 = meshY(s.x, s.z)
  const yaw = toPath(s.x, s.z)
  const b = cx.snowy
  const rand = rng(404)
  const glaze = (c: string) => '#' + new THREE.Color(c).lerp(new THREE.Color('#cfeaff'), 0.45).getHexString()
  b.at(s.x, y0, s.z, yaw + 0.3, () => {
    // a chequered blanket, glazed
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) b.add(box(0.5, 0.04, 0.5), glaze((i + j) % 2 ? '#c8463c' : '#f2ece0'), { pos: [(i - 2) * 0.5, 0.03, (j - 1.5) * 0.5] })
    // basket with its lid ajar and a handle
    b.add(block(0.62, 0.38, 0.42), glaze('#a07448'), { pos: [-0.75, 0.05, -0.35] })
    b.add(torus(0.26, 0.03, 5, 12, Math.PI), glaze('#7e5634'), { pos: [-0.75, 0.43, -0.35] })
    b.add(box(0.64, 0.05, 0.44), glaze('#8a6038'), { pos: [-0.75, 0.48, -0.5], rot: [0.6, 0, 0] })
    // teapot and cups, plates, a cake with a cherry, a bottle
    b.add(sphere(0.16, 10, 8), glaze('#7da3d6'), { pos: [0.35, 0.2, 0.15], scale: [1, 0.85, 1] })
    b.add(cyl(0.025, 0.035, 0.18, 6), glaze('#7da3d6'), { pos: [0.52, 0.24, 0.15], rot: [0, 0, -0.9] })
    b.add(dome(0.08, 8, 3), glaze('#7da3d6'), { pos: [0.35, 0.33, 0.15] })
    for (const [x, z] of [[0.05, 0.45], [0.7, -0.15]]) {
      b.add(cyl(0.05, 0.04, 0.08, 8), glaze('#f2f2f2'), { pos: [x, 0.09, z] })
      b.add(cyl(0.11, 0.11, 0.02, 10), glaze('#e8e8f0'), { pos: [x, 0.05, z] })
    }
    b.add(cyl(0.2, 0.2, 0.16, 12), glaze('#f2d0dc'), { pos: [0.2, 0.13, -0.4] })
    b.add(cyl(0.2, 0.2, 0.03, 12), glaze('#ffffff'), { pos: [0.2, 0.22, -0.4] })
    b.add(sphere(0.035, 6, 5), glaze('#d02040'), { pos: [0.2, 0.26, -0.4] })
    b.add(cyl(0.05, 0.05, 0.3, 8), glaze('#4f8a5f'), { pos: [-0.25, 0.2, 0.55], rot: [0, 0, 1.3] })
    // a glaze of clear ice over everything, with icicles off the basket and blanket edges
    b.add(dome(1, 14, 4), '#d9f2ff', { pos: [0, 0.0, 0], scale: [1.45, 0.12, 1.15] })
    icicles(b, [-1.05, 0.42, -0.14], [-0.45, 0.42, -0.14], 5, 0.18, 2, PAL.iceLite, 0.025)
    icicles(b, [-1.2, 0.05, 1.02], [1.2, 0.05, 1.02], 9, 0.1, 3, PAL.iceLite, 0.02)
  })
  // two stools of ice and a frosted parasol, frozen solid
  for (const d of [-1, 1]) {
    const p = local(s.x, y0, s.z, yaw + 0.3, d * 1.9, 0, 0.3)
    cx.ice.add(column(0.3, 0.45, 6), PAL.ice, { pos: [p[0], meshY(p[0], p[2]) - 0.05, p[2]], top: PAL.iceLite, flat: true })
  }
  const pp = local(s.x, y0, s.z, yaw + 0.3, 1.2, 0, -1.2)
  b.at(pp[0], meshY(pp[0], pp[2]) - 0.1, pp[2], rand(), () => {
    b.add(cyl(0.035, 0.035, 2.4, 6), '#e2e8ee', { pos: [0, 1.2, 0] })
    b.add(cone(1.25, 0.55, 8), glaze('#e8a0b4'), { pos: [0, 2.45, 0], top: '#f6f0f6' })
    icicles(b, [-1.2, 2.18, 0], [1.2, 2.18, 0], 6, 0.3, 5, PAL.iceLite, 0.03)
  })
  cx.perches.push({ x: pp[0], y: meshY(pp[0], pp[2]) + 2.75, z: pp[2], ry: 0 })
}

// ---------------------------------------------------------------------------------------------------------

export function sleigh(cx: Ctx) {
  const s = SITES.sleigh
  const y0 = meshY(s.x, s.z)
  const yaw = YAW_OUT + Math.PI * 0.82 // nose toward the clearing, a little askew
  const b = cx.snowy
  const K = 1.45
  b.at(s.x, y0, s.z, yaw, () => {
    // runners: curled at the front
    for (const x of [-0.75, 0.75]) {
      b.add(tube('runner', [[0, 0.06, -1.6], [0, 0.06, 0.6], [0, 0.12, 1.35], [0, 0.55, 1.75], [0, 0.95, 1.6], [0, 0.85, 1.35]], 0.05, 18, 5), PAL.silver, { pos: [x, 0, 0] })
      for (const z of [-1.1, 0.0, 0.9]) b.add(cyl(0.035, 0.035, 0.45, 5), PAL.silver, { pos: [x, 0.28, z] })
    }
    // the body: ivory with royal-blue panels, a high curled back
    b.add(box(1.5, 0.55, 2.3), '#f4f0e8', { pos: [0, 0.75, -0.1] })
    for (const x of [-0.76, 0.76]) b.add(box(0.03, 0.36, 1.8), PAL.royal, { pos: [x, 0.78, -0.1] })
    b.add(box(1.5, 1.1, 0.18), '#f4f0e8', { pos: [0, 1.25, -1.2], rot: [-0.18, 0, 0] })
    b.add(tube('backcurl', [[-0.75, 1.75, -1.3], [-0.4, 1.95, -1.4], [0, 2.0, -1.42], [0.4, 1.95, -1.4], [0.75, 1.75, -1.3]], 0.09, 12, 6), PAL.gold, {})
    b.add(tube('swan-prow', [[0, 0.95, 1.05], [0, 1.4, 1.25], [0, 1.75, 1.1], [0, 1.7, 0.85], [0, 1.5, 0.9]], 0.1, 14, 6), '#f4f0e8', {})
    b.add(box(1.3, 0.2, 0.9), PAL.royal, { pos: [0, 1.05, -0.65] })
    b.add(box(1.3, 0.75, 0.16), PAL.royal, { pos: [0, 1.4, -1.08], rot: [-0.2, 0, 0] })
    // a white fur throw slipping off one side and snow piled in the seat
    b.add(box(0.9, 0.06, 1.0), '#fbfbfd', { pos: [0.65, 1.0, -0.2], rot: [0, 0, -0.7] })
    b.add(dome(0.6, 10, 4), '#f6fbff', { pos: [0, 1.12, -0.55], scale: [1.05, 0.6, 0.9] })
    b.add(dome(0.5, 10, 4), '#f6fbff', { pos: [0, 1.03, 0.45], scale: [1.2, 0.5, 0.9] })
    icicles(b, [-0.76, 0.48, -1.1], [-0.76, 0.48, 0.9], 6, 0.25, 7, PAL.iceLite, 0.03)
    icicles(b, [0.76, 0.48, -1.1], [0.76, 0.48, 0.9], 6, 0.25, 8, PAL.iceLite, 0.03)
    // the shafts and frozen reins trailing ahead to a broken harness bar
    for (const x of [-0.45, 0.45]) b.add(cyl(0.04, 0.04, 2.6, 5), '#d8d0c0', { pos: [x, 0.42, 2.65], rot: [Math.PI / 2 - 0.12, 0, 0] })
    b.add(cyl(0.05, 0.05, 1.2, 5), '#d8d0c0', { pos: [0.1, 0.12, 4.1], rot: [0.2, 0.3, Math.PI / 2 - 0.15] })
    for (const x of [-0.3, 0.3]) b.add(tube('rein' + x, [[x, 1.25, 0.4], [x * 1.2, 0.5, 1.6], [x * 1.4, 0.06, 3.0], [x * 2, 0.04, 4.6], [x * 3.2 + 0.4, 0.05, 6.0]], 0.03, 20, 4), '#7a3c34', {})
    // the queen's things, spilled in the snow: a silver hand mirror, a fur hat, a scatter of gold coins
    b.add(cyl(0.22, 0.22, 0.03, 14), PAL.silver, { pos: [-1.5, 0.02, 0.6], rot: [0.08, 0, 0.05] })
    b.add(box(0.06, 0.03, 0.32), PAL.silver, { pos: [-1.5, 0.02, 0.98] })
    b.add(cyl(0.3, 0.32, 0.26, 12), '#f8f8fb', { pos: [1.55, 0.13, -1.3], rot: [0.3, 0, 0.2] })
    b.add(sphere(0.07, 6, 5), PAL.royal, { pos: [1.55, 0.32, -1.25] })
    for (let i = 0; i < 9; i++) b.add(cyl(0.045, 0.045, 0.012, 8), PAL.gold, { pos: [0.9 + Math.sin(i * 2.3) * 0.5, 0.01, 1.2 + Math.cos(i * 1.7) * 0.45], rot: [Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3] })
  }, K)
  const lamp = local(s.x, y0, s.z, yaw, 0.85 * K, 1.7 * K, 0.9 * K)
  cx.glow.add(octa(0.12 * K), '#bfe8ff', { pos: lamp, glow: true, intensity: 2.6 })
  const mirror = local(s.x, y0, s.z, yaw, -1.5 * K, 0.06, 0.6 * K)
  cx.glow.add(cyl(0.2 * K, 0.2 * K, 0.01, 14), '#dff4ff', { pos: mirror, glow: true, intensity: 1.4 })
  cx.shapes.push({ kind: 'box', x: s.x, y: y0 + 0.8 * K, z: s.z, hx: 0.85 * K, hy: 0.8 * K, hz: 1.4 * K, ry: yaw })
  // its runner tracks, trailing back the way it came
  const tracks: [number, number][][] = [[], []]
  for (let k = 0; k <= 12; k++) {
    const z = -1.9 * K - k * 2.2
    const bend = Math.sin(k * 0.22) * k * 0.35
    for (const [i, x] of [[0, -0.75 * K], [1, 0.75 * K]] as const) {
      const p = local(s.x, y0, s.z, yaw, x + bend, 0, z)
      tracks[i].push([p[0], p[2]])
    }
  }
  return tracks
}

// ---------------------------------------------------------------------------------------------------------

const _laneEdge = new THREE.Color('#a8e0f5')
const _laneLine = new THREE.Color('#e2f5fd')
export function skatingLane(cx: Ctx) {
  const A = SITES.laneA, B = SITES.laneB
  const dx = B.x - A.x, dz = B.z - A.z
  const len = Math.hypot(dx, dz)
  const ux = dx / len, uz = dz / len
  const yaw = Math.atan2(ux, uz)
  const yA = meshY(A.x, A.z)
  // the ice: a polished lane with a frosted border and faint skate tracks
  const lane = ribbon(
    [
      [A.x + ux * 2.2, A.z + uz * 2.2],
      [B.x - ux * 2.2, B.z - uz * 2.2],
    ],
    7.2,
    (u, v, _x, _z, out) => {
      const e = Math.abs(v)
      // deep blue down the middle, paler toward a frosted border, long curving skate lines scratched pale
      out.set('#6fb8e0').lerp(_laneEdge, Math.min(1, e * e * 1.1))
      const track = Math.abs(Math.sin(v * 6.5 + Math.sin(u * 13) * 1.3)) > 0.95 || Math.abs(Math.sin(v * 4.1 - Math.sin(u * 9 + 1) * 1.6)) > 0.975
      if (track && e < 0.8) out.lerp(_laneLine, 0.75)
      if (e > 0.86) out.set('#e6f4fc')
    },
    { rows: 25, step: 1.0, lift: 0.05 },
  )
  // the two towers
  for (const [T, sgn] of [[A, -1], [B, 1]] as const) {
    const y = meshY(T.x, T.z)
    cx.ice.at(T.x, y, T.z, yaw + (sgn < 0 ? Math.PI : 0), () => {
      const b = cx.ice
      b.add(column(2.5, 0.5, 10), PAL.glacier, { flat: true })
      b.add(column(2.2, 6.2, 12, 0.92), PAL.ice, { pos: [0, 0.5, 0], top: PAL.iceLite, flat: true })
      // block courses: thin darker bands every 1.1 m up the drum
      for (let k = 1; k <= 5; k++) {
        const rr = 2.2 * (1 - (0.08 * (k * 1.1)) / 6.2) + 0.03
        b.add(column(rr, 0.07, 12), PAL.glacier, { pos: [0, 0.5 + k * 1.1, 0], flat: true })
      }
      b.add(column(2.45, 0.45, 12), PAL.iceLite, { pos: [0, 6.6, 0], flat: true })
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        b.add(box(0.55, 0.6, 0.35), PALE[i % PALE.length], { pos: [Math.sin(a) * 2.25, 7.3, Math.cos(a) * 2.25], rot: [0, a, 0], flat: true })
      }
      // a slender faceted spire roof on a short drum, a crystal finial
      b.add(column(1.5, 1.0, 8), PAL.ice, { pos: [0, 7.05, 0], top: PAL.iceLite, flat: true })
      b.add(cone(1.75, 7.2, 8), PAL.navy, { pos: [0, 11.65, 0], top: PAL.glacier, flat: true })
      b.add(crystal(1, 1, 0.5, 0.9), PAL.deep, { pos: [0, 15.1, 0], scale: [0.16, 0.9, 0.16], top: PAL.white, flat: true })
      icicles(b, [-2.3, 6.55, 1.0], [2.3, 6.55, 1.0], 9, 0.5, 21, PAL.iceLite, 0.06)
    })
    cx.snowy.add(cyl(0.04, 0.04, 1.6, 5), PAL.silver, { pos: [T.x, y + 16.4, T.z] })
    cx.snowy.at(T.x, y + 16.8, T.z, yaw + Math.PI / 2, () => cx.snowy.add(extrude('pennant', [[0, 0], [1.4, -0.28], [0, -0.56]], 0.04), PAL.royal, {}))
    // a royal banner hung on the face toward the lane, silver-trimmed, with a snowflake
    cx.snowy.at(T.x, y, T.z, yaw + (sgn < 0 ? Math.PI : 0), () => {
      const s = cx.snowy
      s.add(box(0.06, 0.06, 1.3), PAL.silver, { pos: [0, 5.75, -2.17], rot: [0, Math.PI / 2, 0] })
      s.add(box(1.1, 2.3, 0.05), PAL.royal, { pos: [0, 4.55, -2.2], top: '#3a62c4' })
      s.add(extrude('lanehem', [[-0.55, 0], [0.55, 0], [0.55, -0.4], [0, -0.12], [-0.55, -0.4]], 0.05), PAL.royal, { pos: [0, 3.4, -2.2] })
      for (const x of [-0.58, 0.58]) s.add(box(0.06, 2.3, 0.07), '#e4ecf5', { pos: [x, 4.55, -2.21] })
      for (let k = 0; k < 3; k++) s.add(box(0.06, 0.62, 0.02), '#f2f6fb', { pos: [0, 4.6, -2.24], rot: [0, 0, (k * Math.PI) / 3] })
    })
    for (const a of [0.6, 2.4, 4.1]) {
      const p = local(T.x, y, T.z, yaw, Math.sin(a) * 2.06, 3.6 + (a > 3 ? 1.6 : 0), Math.cos(a) * 2.06)
      cx.glow.add(box(0.32, 0.85, 0.06), '#bfe9ff', { pos: p, rot: [0, yaw + a, 0], glow: true, intensity: 1.6 })
    }
    cx.shapes.push({ kind: 'cyl', x: T.x, y: y + 3.5, z: T.z, r: 2.4, hh: 3.5 })
  }
  // lantern posts down both sides, benches, a pair of skates left on one
  const nx = -uz, nz = ux
  for (let t = 0.15; t <= 0.86; t += 0.175)
    for (const side of [-1, 1]) {
      const x = A.x + dx * t + nx * side * 4.6, z = A.z + dz * t + nz * side * 4.6
      push(cx, 'lanternPost', { x, y: meshY(x, z) - 0.05, z, ry: 0 })
      cx.shapes.push({ kind: 'cyl', x, y: meshY(x, z) + 1.2, z, r: 0.25, hh: 1.2 })
    }
  const benches: [number, number][] = [[0.32, 1], [0.6, 1], [0.45, -1]]
  benches.forEach(([t, side], i) => {
    const x = A.x + dx * t + nx * side * 5.6, z = A.z + dz * t + nz * side * 5.6
    const ry = Math.atan2(-nx * side, -nz * side)
    push(cx, 'bench', { x, y: meshY(x, z), z, ry })
    cx.shapes.push({ kind: 'box', x, y: meshY(x, z) + 0.45, z, hx: 1.05, hy: 0.45, hz: 0.35, ry })
    if (i === 0) {
      cx.snowy.at(x, meshY(x, z) + 0.56, z, ry, () => {
        for (const sx of [-0.25, 0.15]) {
          cx.snowy.add(box(0.12, 0.16, 0.34), '#f2f2f2', { pos: [sx, 0.1, 0], rot: [0, 0.3, 0] })
          cx.snowy.add(box(0.03, 0.03, 0.42), PAL.silver, { pos: [sx, 0.0, 0.02], rot: [0, 0.3, 0] })
        }
        cx.snowy.add(tube('scarf', [[-0.6, 0.02, 0.1], [-0.3, 0.05, 0.25], [0.1, 0.02, 0.2], [0.45, -0.3, 0.3], [0.5, -0.5, 0.32]], 0.05, 12, 5), '#c83a4a', {})
      })
    }
  })
  void yA
  return lane
}

// ---------------------------------------------------------------------------------------------------------

export function workbench(cx: Ctx) {
  const s = SITES.workbench
  const y0 = meshY(s.x, s.z)
  const yaw = toPath(s.x, s.z) + 0.5
  const rand = rng(505)
  cx.snowy.at(s.x, y0, s.z, yaw, () => {
    const b = cx.snowy
    const wood = '#8a6440'
    b.add(block(2.2, 0.12, 0.9), '#a07a52', { pos: [0, 0.9, 0] })
    for (const [x, z] of [[-1, -0.35], [1, -0.35], [-1, 0.35], [1, 0.35]]) b.add(block(0.1, 0.9, 0.1), wood, { pos: [x, 0, z] })
    b.add(block(1.9, 0.06, 0.7), wood, { pos: [0, 0.3, 0] })
    // chisels, a mallet, a rasp, a lantern on the bench
    for (let i = 0; i < 4; i++) {
      b.add(box(0.03, 0.03, 0.26), PAL.silver, { pos: [-0.8 + i * 0.12, 1.04, 0.15], rot: [0, 0.1 * i, 0] })
      b.add(cyl(0.022, 0.022, 0.18, 5), '#6a4a30', { pos: [-0.8 + i * 0.12, 1.04, -0.06], rot: [Math.PI / 2, 0, 0] })
    }
    b.add(box(0.26, 0.16, 0.16), '#7a5434', { pos: [0.1, 1.1, 0.1] })
    b.add(cyl(0.025, 0.025, 0.42, 5), '#6a4a30', { pos: [0.1, 1.06, -0.15], rot: [Math.PI / 2, 0, 0.2] })
    b.add(box(0.5, 0.04, 0.05), '#9aa4b0', { pos: [0.55, 1.0, 0.3] })
    b.add(cyl(0.18, 0.18, 0.02, 10), '#cbb48a', { pos: [-0.3, 0.97, -0.2] })
    // a stool and a bucket of ice chips
    b.add(cyl(0.25, 0.25, 0.08, 10), '#a07a52', { pos: [0.3, 0.55, 1.1] })
    for (const a of [0.5, 2.6, 4.7]) b.add(cyl(0.03, 0.03, 0.55, 5), wood, { pos: [0.3 + Math.sin(a) * 0.18, 0.27, 1.1 + Math.cos(a) * 0.18] })
    b.add(cyl(0.22, 0.18, 0.4, 10), '#7d8a99', { pos: [-1.5, 0.2, 0.7] })
  })
  // the half-carved swan: a rough block with a neck and head emerging from its top
  const sp = local(s.x, y0, s.z, yaw, 0.2, 0, -1.9)
  cx.ice.at(sp[0], meshY(sp[0], sp[2]), sp[2], yaw + 0.4, () => {
    const b = cx.ice
    b.add(block(1.3, 1.0, 1.6), PAL.glacier, { top: PAL.ice, flat: true })
    b.add(sphere(1, 10, 7), PAL.ice, { pos: [0, 1.15, -0.1], scale: [0.5, 0.36, 0.7], top: PAL.iceLite })
    b.add(tube('half-swan', [[0, 1.3, 0.35], [0, 1.75, 0.55], [0, 2.15, 0.35], [0, 2.3, 0.15]], 0.09, 10, 6), PAL.iceLite, {})
    b.add(box(0.2, 0.18, 0.3), PAL.iceLite, { pos: [0, 2.32, 0.24] })
    for (let i = 0; i < 12; i++) b.add(octa(1), PAL.iceLite, { pos: [(rand() - 0.5) * 2.6, 0.04, (rand() - 0.5) * 2.6], scale: 0.06 + rand() * 0.07, rot: [rand() * 3, rand() * 3, 0], flat: true })
  })
  cx.glow.add(octa(0.08), '#ffd9a0', { pos: local(s.x, y0, s.z, yaw, 0.85, 1.12, -0.25), glow: true, intensity: 2.5 })
  cx.shapes.push({ kind: 'box', x: s.x, y: y0 + 0.5, z: s.z, hx: 1.15, hy: 0.5, hz: 0.5, ry: yaw })
  cx.shapes.push({ kind: 'box', x: sp[0], y: meshY(sp[0], sp[2]) + 0.6, z: sp[2], hx: 0.7, hy: 0.6, hz: 0.85, ry: yaw + 0.4 })
}

// ---------------------------------------------------------------------------------------------------------

export function crown(cx: Ctx) {
  const s = SITES.crown
  const y0 = meshY(s.x, s.z)
  const yaw = YAW_OUT + Math.PI // facing the tree (and anyone walking up from the castle)
  cx.iceOuter.at(s.x, y0, s.z, yaw, () => {
    const b = cx.iceOuter
    b.add(column(0.95, 0.3, 6), PAL.glacier, { flat: true })
    b.add(column(0.42, 1.0, 6, 0.8), PAL.ice, { pos: [0, 0.3, 0], top: PAL.iceLite, flat: true })
    b.add(column(0.62, 0.18, 6), PAL.iceLite, { pos: [0, 1.3, 0], flat: true })
  })
  const b = cx.snowy
  b.at(s.x, y0 + 1.48, s.z, yaw + 0.5, () => {
    b.add(box(0.85, 0.2, 0.85), PAL.royal, { pos: [0, 0.1, 0] })
    b.add(sphere(0.45, 10, 6), PAL.royal, { pos: [0, 0.2, 0], scale: [1, 0.3, 1] })
    for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) b.add(cone(0.05, 0.16, 5), PAL.gold, { pos: [x, 0.05, z], rot: [Math.PI, 0, 0] })
    b.add(cyl(0.26, 0.24, 0.16, 12, true), PAL.gold, { pos: [0, 0.42, 0] })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      b.add(cone(0.06, 0.22, 4), PAL.gold, { pos: [Math.sin(a) * 0.25, 0.6, Math.cos(a) * 0.25], flat: true })
    }
  })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const p = local(s.x, y0 + 1.48, s.z, yaw + 0.5, Math.sin(a) * 0.26, 0.42, Math.cos(a) * 0.26)
    cx.glow.add(octa(0.035), i % 2 ? '#7fdcff' : '#ff6a8a', { pos: p, glow: true, intensity: 2.4 })
  }
  cx.glow.add(octa(0.07), '#7fdcff', { pos: [s.x, y0 + 2.18, s.z], glow: true, intensity: 3 })
  cx.shapes.push({ kind: 'cyl', x: s.x, y: y0 + 0.7, z: s.z, r: 0.6, hh: 0.7 })
}

// ---------------------------------------------------------------------------------------------------------

/** A treasure chest frozen into the floor of the second crevasse (seen from the rim). */
export function frozenChest(cx: Ctx) {
  const c = CREVASSES[1]
  // at the foot of the ramp into the crevasse, so it is seen from the ramp and the near rim (and 6 m clear of the
  // ring line, which bridges the crevasse a few metres on: train.md §4.8)
  const p = crevassePoint(c, 0.21)
  const y = meshY(p.x, p.z)
  const yaw = Math.atan2(p.dx, p.dz) + 0.4
  cx.snowy.at(p.x, y - 0.25, p.z, yaw, () => {
    const b = cx.snowy
    b.add(block(0.9, 0.5, 0.6), '#8a5a34', { pos: [0, 0, 0] })
    b.add(cyl(0.3, 0.3, 0.9, 10, false), '#9a6a3c', { pos: [0, 0.5, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.98] })
    for (const x of [-0.3, 0.3]) b.add(box(0.06, 0.82, 0.64), PAL.gold, { pos: [x, 0.45, 0] })
    b.add(box(0.14, 0.16, 0.05), PAL.gold, { pos: [0, 0.5, 0.31] })
  })
  // a block of clear blue ice round it: wood and gold show through, and a warm glow escapes the lid
  cx.clear.add(box(1.5, 1.2, 1.2), '#3f86c8', { pos: [p.x, y + 0.35, p.z], rot: [0.06, yaw + 0.2, -0.05], top: '#8fcdf0', flat: true })
  cx.glow.add(sphere(0.2, 8, 6), '#ffc35a', { pos: [p.x, y + 0.42, p.z], glow: true, intensity: 1.6 })
  cx.glow.add(octa(0.06), PAL.gold, { pos: [p.x, y + 0.6, p.z], glow: true, intensity: 2.2 })
}
